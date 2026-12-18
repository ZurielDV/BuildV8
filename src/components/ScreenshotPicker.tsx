import { DragEvent, useEffect, useRef, useState } from 'react';
import { IMAGE_BUCKET, imageUrl, supabase } from '../lib/supabase';
import { formatBytes, safeFileName } from '../lib/util';

export const MAX_SCREENSHOTS = 5;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

/** A screenshot that's already stored, or a new one waiting to be uploaded. */
export type Shot =
  | { kind: 'saved'; path: string }
  | { kind: 'new'; file: File; preview: string };

export function savedShots(paths: string[]): Shot[] {
  return paths.map((path) => ({ kind: 'saved', path }));
}

/** Uploads any new screenshots and returns the final list of stored paths, in order. */
export async function uploadShots(userId: string, shots: Shot[], onStep?: (n: number, total: number) => void): Promise<string[]> {
  const total = shots.filter((s) => s.kind === 'new').length;
  let done = 0;
  const paths: string[] = [];
  for (const s of shots) {
    if (s.kind === 'saved') { paths.push(s.path); continue; }
    onStep?.(++done, total);
    const path = `${userId}/screenshots/${crypto.randomUUID()}-${safeFileName(s.file.name)}`;
    const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, s.file, { contentType: s.file.type });
    if (error) throw new Error(`Couldn't upload ${s.file.name}: ${error.message}`);
    paths.push(path);
  }
  return paths;
}

export function ScreenshotPicker({ shots, onChange, disabled }: {
  shots: Shot[];
  onChange: (next: Shot[]) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  const free = MAX_SCREENSHOTS - shots.length;

  // Free the memory used by previews of removed images.
  const previews = useRef(new Set<string>());
  useEffect(() => {
    const current = new Set(shots.filter((s) => s.kind === 'new').map((s) => (s as { preview: string }).preview));
    for (const p of previews.current) if (!current.has(p)) URL.revokeObjectURL(p);
    previews.current = current;
  }, [shots]);
  useEffect(() => () => { for (const p of previews.current) URL.revokeObjectURL(p); }, []);

  function add(files: FileList | File[]) {
    const problems: string[] = [];
    const added: Shot[] = [];
    for (const f of Array.from(files)) {
      if (!IMAGE_TYPES.includes(f.type)) { problems.push(`${f.name} isn't a PNG, JPG, GIF or WebP image.`); continue; }
      if (f.size > MAX_IMAGE_BYTES) { problems.push(`${f.name} is ${formatBytes(f.size)}; screenshots must be under 5 MB.`); continue; }
      if (shots.length + added.length >= MAX_SCREENSHOTS) { problems.push(`Only ${MAX_SCREENSHOTS} screenshots fit, so ${f.name} was left out.`); continue; }
      added.push({ kind: 'new', file: f, preview: URL.createObjectURL(f) });
    }
    setNotes(problems);
    if (added.length) onChange([...shots, ...added]);
  }

  function move(i: number, by: -1 | 1) {
    const next = [...shots];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (!disabled && e.dataTransfer.files.length) add(e.dataTransfer.files);
  }

  return (
    <div className="shot-picker">
      <div
        className={`shot-drop${dragging ? ' over' : ''}${free === 0 ? ' full' : ''}`}
        onDragOver={(e) => { e.preventDefault(); if (!disabled && free > 0) setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => !disabled && free > 0 && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && free > 0) { e.preventDefault(); inputRef.current?.click(); } }}
        aria-label="Add screenshots"
      >
        <div className="shot-drop-icon">🖼️</div>
        {free > 0 ? (
          <>
            <div className="shot-drop-title">Drag screenshots here, or click to choose</div>
            <div className="small muted">PNG, JPG, GIF or WebP · up to 5 MB each · you can pick several at once</div>
          </>
        ) : (
          <div className="shot-drop-title">All {MAX_SCREENSHOTS} screenshot slots are full</div>
        )}
        <input ref={inputRef} type="file" multiple accept={IMAGE_TYPES.join(',')} hidden
          onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = ''; }} />
      </div>

      {notes.map((n) => <div key={n} className="small" style={{ color: '#8c1d1d', marginTop: 4 }}>{n}</div>)}

      <div className="shot-slots">
        {Array.from({ length: MAX_SCREENSHOTS }, (_, i) => {
          const s = shots[i];
          if (!s) return <div key={`empty-${i}`} className="shot-slot empty"><span>{i + 1}</span></div>;
          const src = s.kind === 'new' ? s.preview : imageUrl(s.path) ?? '';
          return (
            <div key={s.kind === 'new' ? s.preview : s.path} className="shot-slot">
              <img src={src} alt={`Screenshot ${i + 1}`} />
              <button type="button" className="shot-remove" title="Remove" aria-label={`Remove screenshot ${i + 1}`}
                disabled={disabled} onClick={() => onChange(shots.filter((_, j) => j !== i))}>×</button>
              <div className="shot-tools">
                <button type="button" disabled={disabled || i === 0} onClick={() => move(i, -1)} aria-label="Move left" title="Move left">◀</button>
                <span>{i + 1}</span>
                <button type="button" disabled={disabled || i === shots.length - 1} onClick={() => move(i, 1)} aria-label="Move right" title="Move right">▶</button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="small muted">{shots.length} of {MAX_SCREENSHOTS} screenshots · the first one is shown first on the program's page</div>
    </div>
  );
}
