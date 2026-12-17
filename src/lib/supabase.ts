import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Tidy up stray spaces or quote marks pasted in with the values.
const clean = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/^["']|["']$/g, '') : undefined) || undefined;
const url = clean(import.meta.env.VITE_SUPABASE_URL);
const key = clean(import.meta.env.VITE_SUPABASE_ANON_KEY);

export const configProblem: string | null =
  !url && !key ? 'Neither VITE_SUPABASE_URL nor VITE_SUPABASE_ANON_KEY reached this build.'
  : !url ? 'VITE_SUPABASE_URL did not reach this build (VITE_SUPABASE_ANON_KEY did).'
  : !key ? 'VITE_SUPABASE_ANON_KEY did not reach this build (VITE_SUPABASE_URL did).'
  : url.includes('your-project-ref') || url.includes('your-project-url') ? 'VITE_SUPABASE_URL still has the example text in it.'
  : null;

export const isConfigured = configProblem === null;
export const supabaseUrl = (url ?? '').replace(/\/+$/, '');
export const supabaseKey = key ?? '';

// When Supabase isn't set up yet, we still create a client pointing nowhere so the
// site renders and shows a friendly setup message instead of crashing.
export const supabase: SupabaseClient = createClient(
  isConfigured ? url! : 'https://example.invalid',
  isConfigured ? key! : 'not-configured',
  {
    auth: {
      // Remember the login in this browser and keep it fresh automatically.
      // (Supabase stores only a login token here, never the password.)
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'buildv8-auth',
    },
  },
);

export const SOFTWARE_BUCKET = 'software-files';
export const IMAGE_BUCKET = 'images';
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const ALLOWED_EXTENSIONS = [
  '.exe', '.msi', '.zip', '.7z', '.rar', '.dmg', '.pkg', '.appimage', '.deb', '.rpm', '.apk', '.tar.gz',
];

export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}
