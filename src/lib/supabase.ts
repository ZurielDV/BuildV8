import { createClient, SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isConfigured = Boolean(url && key && !url.includes('your-project-ref'));

// When Supabase isn't set up yet, we still create a client pointing nowhere so the
// site renders and shows a friendly setup message instead of crashing.
export const supabase: SupabaseClient = createClient(
  isConfigured ? url! : 'https://example.invalid',
  isConfigured ? key! : 'not-configured',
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
