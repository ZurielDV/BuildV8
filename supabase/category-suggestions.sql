-- Build V8: members suggest new categories, admins approve them.
-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- It is safe to run again.

create table if not exists public.category_suggestions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 40),
  icon text not null default '📦' check (char_length(icon) between 1 and 8),
  reason text check (reason is null or char_length(reason) <= 300),
  suggested_by uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  category_id int references public.categories(id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists category_suggestions_status on public.category_suggestions (status, created_at);

alter table public.category_suggestions enable row level security;

-- How many suggestions this person is still waiting on (used to stop spam).
create or replace function public.my_pending_category_suggestions()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.category_suggestions where suggested_by = auth.uid() and status = 'pending'
$$;

drop policy if exists "category suggestions insert" on public.category_suggestions;
create policy "category suggestions insert" on public.category_suggestions for insert to authenticated
  with check (suggested_by = auth.uid() and status = 'pending' and category_id is null and reviewed_at is null
              and public.my_pending_category_suggestions() < 3);

drop policy if exists "category suggestions read" on public.category_suggestions;
create policy "category suggestions read" on public.category_suggestions for select
  using (suggested_by = auth.uid() or public.is_admin());

drop policy if exists "category suggestions delete" on public.category_suggestions;
create policy "category suggestions delete" on public.category_suggestions for delete
  using ((suggested_by = auth.uid() and status = 'pending') or public.is_admin());

-- Only the approve/reject function changes a suggestion.
revoke all on public.category_suggestions from anon, authenticated;
grant select, insert, delete on public.category_suggestions to authenticated;

-- Admins approve (optionally fixing the name or icon) or reject a suggestion.
-- Approving creates the category at the end of the list.
create or replace function public.review_category_suggestion(
  suggestion uuid, approve boolean, final_name text default null, final_icon text default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  s public.category_suggestions;
  nm text; ic text; base text; sl text; n int := 1; new_id int;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into s from public.category_suggestions where id = suggestion for update;
  if s.id is null then raise exception 'Suggestion not found'; end if;
  if s.status <> 'pending' then raise exception 'That suggestion has already been reviewed'; end if;

  if not approve then
    update public.category_suggestions set status = 'rejected', reviewed_at = now() where id = suggestion;
    return null;
  end if;

  nm := btrim(coalesce(nullif(btrim(final_name), ''), s.name));
  ic := coalesce(nullif(btrim(final_icon), ''), s.icon);
  if char_length(nm) not between 2 and 40 then raise exception 'Category names must be 2 to 40 characters'; end if;
  if exists (select 1 from public.categories where lower(name) = lower(nm)) then
    raise exception 'There is already a category called %', nm;
  end if;

  base := btrim(regexp_replace(lower(nm), '[^a-z0-9]+', '-', 'g'), '-');
  if base = '' then base := 'category'; end if;
  sl := base;
  while exists (select 1 from public.categories where slug = sl) loop
    n := n + 1; sl := base || '-' || n;
  end loop;

  insert into public.categories (slug, name, icon, sort_order)
  values (sl, nm, ic, coalesce((select max(sort_order) from public.categories), 0) + 1)
  returning id into new_id;

  update public.category_suggestions
     set status = 'approved', reviewed_at = now(), category_id = new_id, name = nm, icon = ic
   where id = suggestion;
  return new_id;
end $$;

revoke execute on function public.review_category_suggestion(uuid, boolean, text, text) from public;
grant execute on function public.review_category_suggestion(uuid, boolean, text, text) to authenticated;
grant execute on function public.my_pending_category_suggestions() to authenticated;
