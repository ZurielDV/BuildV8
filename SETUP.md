# Setting up Build V8

About 15 minutes. You need your Supabase project (the free plan is fine).

## 1. Create the database

1. Open your project on supabase.com.
2. In the left menu, click **SQL Editor**, then **New query**.
3. Open `supabase/schema.sql` from this repository, copy **all** of it, paste it into the editor and click **Run**.
4. You should see "Success. No rows returned". This only needs doing once. (Running it a second time gives "already exists" errors; that's harmless.)

## 2. Set up logins

In Supabase, go to **Authentication → URL Configuration**:

- **Site URL**: the address your site will live at (for testing in Bolt, use the preview address Bolt shows you; change it later when you have a domain).
- **Redirect URLs**: add the same address, plus the same address followed by `/reset-password`.

Optional: under **Authentication → Emails**, edit the "Confirm signup" email so it mentions Build V8.

## 3. Connect the site to Supabase

1. In Supabase, go to **Project Settings → API** (sometimes called **Data API**).
2. Copy the **Project URL** and the **anon public** key (also called the *publishable* key).
3. Create a file called `.env` in the project's top folder (in Bolt: right-click the file list → New File) with:

```
VITE_SUPABASE_URL=paste-the-project-url-here
VITE_SUPABASE_ANON_KEY=paste-the-anon-key-here
```

The anon key is designed to be used in the browser; the database's security rules protect your data.
**Never** use the `service_role` / secret key in the site. If you ever paste it anywhere public, reset it in Supabase straight away.

## 4. Make yourself an admin

1. Open the site and sign up with your own account. Confirm your email.
2. Back in Supabase **SQL Editor**, run (with your username):

```sql
update public.profiles set is_admin = true where username = 'YOUR_USERNAME';
```

3. Log out and back in. You'll now see **Admin** in the header, where you approve or reject uploads and handle reports.

## 5. Running it

- **In Bolt.new**: import this repository, add the `.env` file from step 3, and Bolt runs it automatically.
- **On your own computer**: install Node.js 22 or newer, then run `npm install` and `npm run dev`, and open http://localhost:8080.

## 6. Putting it online

Netlify and Vercel both work (Bolt can deploy to Netlify for you). Add the two `VITE_SUPABASE_...` values as environment variables in the host's settings, and update the Site URL in step 2 to your real address. The `public/_redirects` (Netlify) and `vercel.json` (Vercel) files are already here so links to pages like `/groups/my-group` work.

## If the site can't read the database

Signs: the category list on the Upload page is empty, the sidebar says "Couldn't load categories", or you see "permission denied" errors.
Some Supabase projects don't open new tables to the website automatically. Fix it once by running `supabase/fix-permissions.sql` in the SQL Editor, the same way as step 1. It's safe to run more than once.

## Category suggestions

Members can suggest new categories on the Categories page, and admins approve or reject them on the Admin page. New projects get this from `schema.sql`. If your project was set up before this was added, run `supabase/category-suggestions.sql` once in the SQL Editor (SQL Editor → New query → paste → Run). Running it twice does no harm.

## Things to know

- **File size limit:** 50 MB per file, which is the most Supabase's free plan allows. On a paid plan you can raise it: change `file_size_limit` on the `software-files` bucket in Supabase (Storage → bucket settings) and `MAX_FILE_BYTES` in `src/lib/supabase.ts`.
- **Checking uploads:** the admin page links each pending file to VirusTotal using its checksum. Automatic scanning can be added later.
- **Before launch:** fill in your contact email on the Contact page (`src/pages/Info.tsx`), and have the Privacy page checked properly.
