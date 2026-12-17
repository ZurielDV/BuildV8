import { supabase, supabaseKey, supabaseUrl } from './supabase';

export interface UploadProgress {
  loaded: number;
  total: number;
  /** Bytes per second, averaged over the last few seconds. */
  speed: number;
}

export interface UploadHandle {
  promise: Promise<void>;
  cancel: () => void;
}

/**
 * Uploads a file to Supabase Storage like supabase.storage.upload(), but reports
 * progress as it goes and can be cancelled. Same address, same login, same rules.
 */
export function uploadWithProgress(
  bucket: string,
  path: string,
  file: File,
  onProgress: (p: UploadProgress) => void,
): UploadHandle {
  const xhr = new XMLHttpRequest();
  let cancelled = false;

  const promise = (async () => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('Your login has expired. Please log in again.');
    if (cancelled) throw new Error('Upload cancelled.');

    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    await new Promise<void>((resolve, reject) => {
      const samples: { t: number; loaded: number }[] = [];

      xhr.open('POST', `${supabaseUrl}/storage/v1/object/${bucket}/${encodedPath}`);
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.setRequestHeader('apikey', supabaseKey);
      xhr.setRequestHeader('x-upsert', 'false');
      xhr.setRequestHeader('cache-control', '3600');
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');

      xhr.upload.onprogress = (e) => {
        if (!e.lengthComputable) return;
        const now = performance.now();
        samples.push({ t: now, loaded: e.loaded });
        while (samples.length > 2 && now - samples[0].t > 4000) samples.shift();
        const first = samples[0];
        const seconds = (now - first.t) / 1000;
        const speed = seconds > 0.2 ? (e.loaded - first.loaded) / seconds : 0;
        onProgress({ loaded: e.loaded, total: e.total, speed });
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) return resolve();
        let message = `Upload failed (error ${xhr.status}).`;
        try {
          const body = JSON.parse(xhr.responseText);
          message = body.message || body.error || message;
        } catch { /* keep the generic message */ }
        if (xhr.status === 413 || /maximum allowed size|too large/i.test(message)) {
          message = 'That file is bigger than the storage limit allows.';
        }
        reject(new Error(message));
      };
      xhr.onerror = () => reject(new Error('The connection dropped during the upload. Please check your internet and try again.'));
      xhr.onabort = () => reject(new Error('Upload cancelled.'));

      xhr.send(file);
    });
  })();

  return {
    promise,
    cancel: () => {
      cancelled = true;
      xhr.abort();
    },
  };
}

export function formatDuration(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '…';
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} sec`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m} min ${s.toString().padStart(2, '0')} sec`;
}
