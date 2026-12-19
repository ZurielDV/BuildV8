-- Build V8 database schema
-- Run this whole file once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- It creates the tables, security rules (RLS), storage buckets and helper functions.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique not null check (username ~ '^[A-Za-z0-9_]{3,24}$'),
  avatar_url text,
  bio text check (char_length(bio) <= 500),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index profiles_username_lower on public.profiles (lower(username));

-- Create a profile automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  wanted text := coalesce(new.raw_user_meta_data ->> 'username', '');
  final text;
begin
  if wanted !~ '^[A-Za-z0-9_]{3,24}$' then
    wanted := 'user_' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;
  final := wanted;
  if exists (select 1 from public.profiles where lower(username) = lower(final)) then
    final := left(wanted, 19) || '_' || substr(replace(new.id::text, '-', ''), 1, 4);
  end if;
  insert into public.profiles (id, username) values (new.id, final);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------
create table public.categories (
  id serial primary key,
  slug text unique not null,
  name text not null,
  icon text not null default '📦',
  sort_order int not null default 0
);

insert into public.categories (slug, name, icon, sort_order) values
  ('internet', 'Internet', '🌐', 1),
  ('multimedia', 'Multimedia', '🎵', 2),
  ('security', 'Security', '🛡️', 3),
  ('utilities', 'Utilities', '🔧', 4),
  ('office', 'Office', '📄', 5),
  ('developer-tools', 'Developer Tools', '💻', 6),
  ('graphics', 'Graphics & Design', '🎨', 7),
  ('games', 'Games', '🎮', 8),
  ('system', 'System Tools', '⚙️', 9),
  ('mobile', 'Android Apps', '📱', 10),
  ('retro', 'Retro & Classic', '💾', 11);

-- ---------------------------------------------------------------------------
-- Groups (declared before software, because software can belong to a group)
-- ---------------------------------------------------------------------------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[a-z0-9-]{3,40}$'),
  name text not null check (char_length(name) between 3 and 60),
  description text check (char_length(description) <= 2000),
  icon_url text,
  is_private boolean not null default false,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid references public.groups (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  invitee_id uuid not null references public.profiles (id) on delete cascade,
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  unique (group_id, invitee_id)
);

create or replace function public.group_role(gid uuid)
returns text language sql stable security definer set search_path = public as $$
  select role from public.group_members where group_id = gid and user_id = auth.uid();
$$;

create or replace function public.can_view_group(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.groups g
    where g.id = gid
      and (not g.is_private
           or exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = auth.uid())
           or exists (select 1 from public.group_invites i where i.group_id = g.id and i.invitee_id = auth.uid() and i.status = 'pending')
           or public.is_admin())
  );
$$;

-- The creator becomes the owner automatically.
create or replace function public.handle_new_group()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.group_members (group_id, user_id, role) values (new.id, new.owner_id, 'owner');
  return new;
end $$;

create trigger on_group_created
  after insert on public.groups
  for each row execute function public.handle_new_group();

-- ---------------------------------------------------------------------------
-- Software
-- ---------------------------------------------------------------------------
create table public.software (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  version text not null check (char_length(version) between 1 and 30),
  summary text not null check (char_length(summary) between 10 and 200),
  description text check (char_length(description) <= 10000),
  changelog text check (char_length(changelog) <= 10000),
  category_id int not null references public.categories (id),
  os text[] not null default '{}',
  licence text not null check (licence in ('Freeware', 'Open Source', 'Shareware', 'Free Trial')),
  homepage text,
  tags text[] not null default '{}',
  file_path text not null unique,
  file_name text not null,
  file_size bigint not null check (file_size > 0),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  screenshot_urls text[] not null default '{}',
  icon_url text,
  uploader_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid references public.groups (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text,
  download_count bigint not null default 0,
  rating_avg numeric(3, 2) not null default 0,
  rating_count int not null default 0,
  is_editors_pick boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index software_status_created_idx on public.software (status, created_at desc);
create index software_category_idx on public.software (category_id);
create index software_downloads_idx on public.software (download_count desc);

-- Only the file's own allowed extensions.
alter table public.software add constraint software_file_ext check (
  lower(file_name) ~ '\.(exe|msi|zip|7z|rar|dmg|pkg|appimage|deb|rpm|apk|tar\.gz)$'
);

-- Uploaders must belong to the group they attach a file to.
create or replace function public.check_software_group()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.group_id is not null and not exists (
    select 1 from public.group_members where group_id = new.group_id and user_id = new.uploader_id
  ) then
    raise exception 'You must be a member of this group to add files to it';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger software_group_check
  before insert or update on public.software
  for each row execute function public.check_software_group();

-- Editing a file sends it back to the review queue (unless an admin edits it).
create or replace function public.software_reset_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and current_setting('buildv8.internal', true) is distinct from 'on'
     and (new.file_path is distinct from old.file_path or new.name is distinct from old.name
          or new.version is distinct from old.version) then
    new.status := 'pending';
  end if;
  return new;
end $$;

create trigger software_status_reset
  before update on public.software
  for each row execute function public.software_reset_status();

-- ---------------------------------------------------------------------------
-- Ratings, comments, reports
-- ---------------------------------------------------------------------------
create table public.ratings (
  software_id uuid references public.software (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (software_id, user_id)
);

create or replace function public.refresh_rating()
returns trigger language plpgsql security definer set search_path = public as $$
declare sid uuid := coalesce(new.software_id, old.software_id);
begin
  perform set_config('buildv8.internal', 'on', true);
  update public.software s set
    rating_avg = coalesce((select avg(stars) from public.ratings where software_id = sid), 0),
    rating_count = (select count(*) from public.ratings where software_id = sid)
  where s.id = sid;
  perform set_config('buildv8.internal', 'off', true);
  return null;
end $$;

create trigger ratings_refresh
  after insert or update or delete on public.ratings
  for each row execute function public.refresh_rating();

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  software_id uuid not null references public.software (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 3000),
  created_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  software_id uuid not null references public.software (id) on delete cascade,
  reporter_id uuid references public.profiles (id) on delete set null,
  reason text not null check (reason in ('malware', 'copyright', 'broken', 'spam', 'other')),
  details text check (char_length(details) <= 2000),
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Discussions
-- ---------------------------------------------------------------------------
create table public.discussions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) between 1 and 10000),
  is_pinned boolean not null default false,
  is_locked boolean not null default false,
  reply_count int not null default 0,
  last_reply_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.discussion_replies (
  id uuid primary key default gen_random_uuid(),
  discussion_id uuid not null references public.discussions (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 10000),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_reply()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select is_locked from public.discussions where id = new.discussion_id) then
    raise exception 'This discussion is locked';
  end if;
  update public.discussions
     set reply_count = reply_count + 1, last_reply_at = now()
   where id = new.discussion_id;
  return new;
end $$;

create trigger on_reply_created
  before insert on public.discussion_replies
  for each row execute function public.handle_new_reply();

create or replace function public.handle_deleted_reply()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.discussions set reply_count = greatest(reply_count - 1, 0) where id = old.discussion_id;
  return old;
end $$;

create trigger on_reply_deleted
  after delete on public.discussion_replies
  for each row execute function public.handle_deleted_reply();

-- ---------------------------------------------------------------------------
-- Functions the website calls (RPC)
-- ---------------------------------------------------------------------------

-- Count a download, but only for approved files.
create or replace function public.record_download(sid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('buildv8.internal', 'on', true);
  update public.software set download_count = download_count + 1
   where id = sid and status = 'approved';
  perform set_config('buildv8.internal', 'off', true);
end $$;

create or replace function public.moderate_software(sid uuid, new_status text, reason text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if new_status not in ('pending', 'approved', 'rejected') then raise exception 'Bad status'; end if;
  update public.software set status = new_status, reject_reason = reason where id = sid;
end $$;

create or replace function public.set_editors_pick(sid uuid, pick boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.software set is_editors_pick = pick where id = sid;
end $$;

create or replace function public.invite_to_group(gid uuid, invitee_username text)
returns void language plpgsql security definer set search_path = public as $$
declare target uuid;
begin
  if public.group_role(gid) not in ('owner', 'admin') then
    raise exception 'Only group owners and admins can invite people';
  end if;
  select id into target from public.profiles where lower(username) = lower(invitee_username);
  if target is null then raise exception 'No user called %', invitee_username; end if;
  if exists (select 1 from public.group_members where group_id = gid and user_id = target) then
    raise exception '% is already a member', invitee_username;
  end if;
  insert into public.group_invites (group_id, invitee_id, inviter_id)
  values (gid, target, auth.uid())
  on conflict (group_id, invitee_id) do update set status = 'pending', inviter_id = auth.uid(), created_at = now();
end $$;

create or replace function public.respond_to_invite(invite uuid, accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare inv public.group_invites;
begin
  select * into inv from public.group_invites where id = invite and invitee_id = auth.uid() and status = 'pending';
  if inv.id is null then raise exception 'Invite not found'; end if;
  update public.group_invites set status = case when accept then 'accepted' else 'declined' end where id = invite;
  if accept then
    insert into public.group_members (group_id, user_id) values (inv.group_id, auth.uid())
    on conflict do nothing;
  end if;
end $$;

create or replace function public.join_public_group(gid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  if (select is_private from public.groups where id = gid) is distinct from false then
    raise exception 'This group is invite-only';
  end if;
  insert into public.group_members (group_id, user_id) values (gid, auth.uid()) on conflict do nothing;
end $$;

create or replace function public.leave_group(gid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.group_role(gid) = 'owner' then
    raise exception 'Owners cannot leave their own group. Delete it instead, or hand it over first.';
  end if;
  delete from public.group_members where group_id = gid and user_id = auth.uid();
end $$;

create or replace function public.set_member_role(gid uuid, member uuid, new_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.group_role(gid) <> 'owner' then raise exception 'Only the owner can change roles'; end if;
  if new_role not in ('admin', 'member') then raise exception 'Bad role'; end if;
  if member = auth.uid() then raise exception 'You cannot change your own role'; end if;
  update public.group_members set role = new_role where group_id = gid and user_id = member;
end $$;

create or replace function public.remove_member(gid uuid, member uuid)
returns void language plpgsql security definer set search_path = public as $$
declare my_role text := public.group_role(gid);
declare their_role text;
begin
  select role into their_role from public.group_members where group_id = gid and user_id = member;
  if their_role = 'owner' then raise exception 'The owner cannot be removed'; end if;
  if not (my_role = 'owner' or (my_role = 'admin' and their_role = 'member')) then
    raise exception 'You do not have permission to remove this member';
  end if;
  delete from public.group_members where group_id = gid and user_id = member;
end $$;

create or replace function public.moderate_discussion(did uuid, pinned boolean, locked boolean)
returns void language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from public.discussions where id = did;
  if coalesce(public.group_role(gid), '') not in ('owner', 'admin') and not public.is_admin() then
    raise exception 'Only group owners and admins can do that';
  end if;
  update public.discussions set is_pinned = pinned, is_locked = locked where id = did;
end $$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_invites enable row level security;
alter table public.software enable row level security;
alter table public.ratings enable row level security;
alter table public.comments enable row level security;
alter table public.reports enable row level security;
alter table public.discussions enable row level security;
alter table public.discussion_replies enable row level security;

-- Profiles: public to read; users edit only their own username, bio and avatar.
create policy "profiles readable" on public.profiles for select using (true);
create policy "profiles self update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from anon, authenticated;
grant update (username, bio, avatar_url) on public.profiles to authenticated;

create policy "categories readable" on public.categories for select using (true);

-- Software: approved files are public; uploaders and admins also see pending/rejected ones.
create policy "software readable" on public.software for select
  using (status = 'approved' or uploader_id = auth.uid() or public.is_admin());
create policy "software insert own" on public.software for insert to authenticated
  with check (uploader_id = auth.uid() and status = 'pending' and download_count = 0
              and rating_count = 0 and not is_editors_pick);
create policy "software update own" on public.software for update to authenticated
  using (uploader_id = auth.uid() or public.is_admin())
  with check (uploader_id = auth.uid() or public.is_admin());
create policy "software delete own" on public.software for delete to authenticated
  using (uploader_id = auth.uid() or public.is_admin());
-- Uploaders can only change descriptive fields. Status, counts and picks go through the functions above.
revoke update on public.software from anon, authenticated;
grant update (name, version, summary, description, changelog, category_id, os, licence, homepage, tags,
              file_path, file_name, file_size, sha256, screenshot_urls, icon_url, group_id)
  on public.software to authenticated;

create policy "ratings readable" on public.ratings for select using (true);
create policy "ratings own insert" on public.ratings for insert to authenticated with check (
  user_id = auth.uid() and exists (select 1 from public.software s where s.id = software_id and s.status = 'approved'));
create policy "ratings own update" on public.ratings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "ratings own delete" on public.ratings for delete to authenticated using (user_id = auth.uid());

create policy "comments readable" on public.comments for select using (
  exists (select 1 from public.software s where s.id = software_id
          and (s.status = 'approved' or s.uploader_id = auth.uid() or public.is_admin())));
create policy "comments insert" on public.comments for insert to authenticated with check (
  author_id = auth.uid() and exists (select 1 from public.software s where s.id = software_id and s.status = 'approved'));
create policy "comments delete" on public.comments for delete to authenticated
  using (author_id = auth.uid() or public.is_admin());

create policy "reports insert" on public.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy "reports admin read" on public.reports for select using (public.is_admin());
create policy "reports admin update" on public.reports for update using (public.is_admin());

-- Groups
create policy "groups readable" on public.groups for select using (public.can_view_group(id));
create policy "groups create" on public.groups for insert to authenticated with check (owner_id = auth.uid());
create policy "groups update" on public.groups for update to authenticated
  using (public.group_role(id) in ('owner', 'admin') or public.is_admin())
  with check (public.group_role(id) in ('owner', 'admin') or public.is_admin());
create policy "groups delete" on public.groups for delete to authenticated
  using (owner_id = auth.uid() or public.is_admin());
revoke update on public.groups from anon, authenticated;
grant update (name, description, icon_url, is_private) on public.groups to authenticated;

-- Membership changes happen only through the functions above.
create policy "members readable" on public.group_members for select using (public.can_view_group(group_id));

create policy "invites readable" on public.group_invites for select to authenticated
  using (invitee_id = auth.uid() or public.group_role(group_id) in ('owner', 'admin'));
create policy "invites cancel" on public.group_invites for delete to authenticated
  using (public.group_role(group_id) in ('owner', 'admin'));

create policy "discussions readable" on public.discussions for select using (public.can_view_group(group_id));
create policy "discussions create" on public.discussions for insert to authenticated
  with check (author_id = auth.uid() and public.group_role(group_id) is not null
              and not is_pinned and not is_locked and reply_count = 0);
create policy "discussions edit own" on public.discussions for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "discussions delete" on public.discussions for delete to authenticated
  using (author_id = auth.uid() or public.group_role(group_id) in ('owner', 'admin') or public.is_admin());
revoke update on public.discussions from anon, authenticated;
grant update (title, body) on public.discussions to authenticated;

create policy "replies readable" on public.discussion_replies for select using (
  exists (select 1 from public.discussions d where d.id = discussion_id and public.can_view_group(d.group_id)));
create policy "replies create" on public.discussion_replies for insert to authenticated with check (
  author_id = auth.uid() and exists (
    select 1 from public.discussions d where d.id = discussion_id and public.group_role(d.group_id) is not null));
create policy "replies delete" on public.discussion_replies for delete to authenticated using (
  author_id = auth.uid() or public.is_admin() or exists (
    select 1 from public.discussions d where d.id = discussion_id and public.group_role(d.group_id) in ('owner', 'admin')));

-- ---------------------------------------------------------------------------
-- Storage
-- software-files is PRIVATE: files are handed out through short-lived links,
-- and only once an admin has approved them. 50 MB matches Supabase's free plan.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('software-files', 'software-files', false, 52428800)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 5242880, array['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
on conflict (id) do nothing;

-- Files go in a folder named after the uploader's user id, with an allowed extension.
create policy "software files upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'software-files'
  and (storage.foldername(name))[1] = auth.uid()::text
  and lower(name) ~ '\.(exe|msi|zip|7z|rar|dmg|pkg|appimage|deb|rpm|apk|tar\.gz)$'
);

create policy "software files read" on storage.objects for select using (
  bucket_id = 'software-files' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_admin()
    or exists (select 1 from public.software s where s.file_path = objects.name and s.status = 'approved')
  )
);

create policy "software files delete" on storage.objects for delete to authenticated using (
  bucket_id = 'software-files' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
);

create policy "images upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text
);
create policy "images read" on storage.objects for select using (bucket_id = 'images');
create policy "images delete" on storage.objects for delete to authenticated using (
  bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text
);

-- ---------------------------------------------------------------------------
-- Make sure the website can reach the tables, even on projects where new
-- tables aren't opened up automatically. (Same as fix-permissions.sql.)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

-- Everyone may read (row level security filters what they actually see).
grant select on all tables in schema public to anon, authenticated;

-- Logged-in users may add and remove things (again filtered by the rules).
grant insert, delete on all tables in schema public to authenticated;
grant update on public.ratings, public.reports to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Editing is limited to safe columns. Status, download counts, admin flags
-- and roles can only be changed through the checked functions.
revoke update on public.profiles, public.software, public.groups, public.discussions,
  public.categories, public.group_members, public.group_invites, public.comments,
  public.discussion_replies from anon, authenticated;
grant update (username, bio, avatar_url) on public.profiles to authenticated;
grant update (name, version, summary, description, changelog, category_id, os, licence, homepage, tags,
              file_path, file_name, file_size, sha256, screenshot_urls, icon_url, group_id)
  on public.software to authenticated;
grant update (name, description, icon_url, is_private) on public.groups to authenticated;
grant update (title, body) on public.discussions to authenticated;

-- Nobody but admins (through the dashboard) changes the category list.
revoke insert, delete on public.categories from anon, authenticated;

-- The website's functions (download counter, approvals, invites, ...).
grant execute on all functions in schema public to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Category suggestions (also in category-suggestions.sql for existing projects)
-- ---------------------------------------------------------------------------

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
