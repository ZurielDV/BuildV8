# Build V8

Build V8: a community software download platform with a 2007 to 2010 Web 2.0 look.

- Direct downloads of real program files (.exe, .msi, .zip, .7z, .rar, .dmg, .pkg, .AppImage, .deb, .rpm, .apk, .tar.gz)
- Every upload is reviewed by an admin before it goes public, and shows its SHA-256 checksum
- Ratings, comments, tag cloud, categories, search and file reports
- Groups: create a project, invite members, share files and run discussions (public or private)

Built with React, Vite and Supabase (accounts, database and file storage).

**To get it running, follow [SETUP.md](SETUP.md).**

## Project layout

| Path | What's in it |
|---|---|
| `supabase/schema.sql` | The whole database: tables, security rules, storage buckets and functions. Run once in Supabase. |
| `src/pages/` | One file per area of the site (home, software page, upload, groups, admin, ...) |
| `src/components/` | The header, sidebar, footer and shared building blocks |
| `src/styles.css` | All the Web 2.0 styling |
| `src/lib/` | Supabase connection, login state and small helpers |
