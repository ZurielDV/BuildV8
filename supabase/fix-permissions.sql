-- Build V8: permissions fix
-- Run this in Supabase (SQL Editor -> New query -> paste -> Run) if the site
-- can't read the database: empty category list, "permission denied" errors,
-- or nothing showing up anywhere. It is safe to run more than once.
--
-- It lets the website reach the tables. The row level security rules in
-- schema.sql still decide exactly what each visitor can see and change.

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
