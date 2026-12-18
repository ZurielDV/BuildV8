import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Box, ErrorNotice, LoginPrompt } from '../components/ui';
import { ScreenshotPicker, Shot, uploadShots } from '../components/ScreenshotPicker';
import { useAuth } from '../lib/auth';
import { ALLOWED_EXTENSIONS, IMAGE_BUCKET, isConfigured, MAX_FILE_BYTES, SOFTWARE_BUCKET, supabase } from '../lib/supabase';
import type { Category, Group } from '../lib/types';
import { formatDuration, uploadWithProgress, UploadProgress } from '../lib/upload';
import { errorMessage, formatBytes, safeFileName, sha256Hex } from '../lib/util';

const OS_OPTIONS = ['Windows', 'macOS', 'Linux', 'Android'];
const LICENCES = ['Freeware', 'Open Source', 'Shareware', 'Free Trial'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function hasAllowedExtension(name: string) {
  const lower = name.toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export default function Upload() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [cats, setCats] = useState<Category[]>([]);
  const [myGroups, setMyGroups] = useState<Pick<Group, 'id' | 'name'>[]>([]);

  const [name, setName] = useState('');
  const [version, setVersion] = useState('');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [changelog, setChangelog] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [os, setOs] = useState<string[]>([]);
  const [licence, setLicence] = useState('Freeware');
  const [homepage, setHomepage] = useState('');
  const [tags, setTags] = useState('');
  const [groupId, setGroupId] = useState(params.get('group') ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [icon, setIcon] = useState<File | null>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);

  // Warn before leaving the page in the middle of an upload.
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isConfigured) return;
    supabase.from('categories').select('*').order('sort_order').then(({ data, error: e }) => {
      if (e) setError(`Couldn't load the categories: ${e.message}`);
      else if (!data?.length) setError("Couldn't load the categories: the database returned none. See SETUP.md, \"If the site can't read the database\".");
      setCats((data ?? []) as Category[]);
    });
  }, []);

  useEffect(() => {
    if (!session) return;
    supabase.from('group_members').select('groups(id, name)').eq('user_id', session.user.id)
      .then(({ data }) => setMyGroups(((data ?? []) as unknown as { groups: Pick<Group, 'id' | 'name'> }[]).map((r) => r.groups).filter(Boolean)));
  }, [session]);

  if (!session) return <Box title="Upload Software"><LoginPrompt what="upload software" /></Box>;

  function pickFile(f: File | null) {
    setError(null);
    if (!f) { setFile(null); return; }
    if (!hasAllowedExtension(f.name)) {
      setError(`"${f.name}" isn't an allowed file type. Allowed: ${ALLOWED_EXTENSIONS.join(', ')}`);
      setFile(null);
      return;
    }
    if (f.size > MAX_FILE_BYTES) {
      setError(`That file is ${formatBytes(f.size)}. The current limit is ${formatBytes(MAX_FILE_BYTES)}.`);
      setFile(null);
      return;
    }
    setFile(f);
    if (!name) setName(f.name.replace(/\.(tar\.gz|[a-z0-9]+)$/i, '').replace(/[_-]+/g, ' '));
  }

  async function uploadImage(userId: string, folder: string, img: File): Promise<string> {
    if (!img.type.startsWith('image/') || img.size > MAX_IMAGE_BYTES) throw new Error(`${img.name} must be an image under 5 MB.`);
    const path = `${userId}/${folder}/${crypto.randomUUID()}-${safeFileName(img.name)}`;
    const { error: e } = await supabase.storage.from(IMAGE_BUCKET).upload(path, img, { contentType: img.type });
    if (e) throw e;
    return path;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!session || !file) return;
    setError(null);
    const userId = session.user.id;
    let filePath: string | null = null;
    try {
      setBusy('Calculating checksum…');
      const sha256 = await sha256Hex(file);

      setBusy('Uploading…');
      const path = `${userId}/${crypto.randomUUID()}/${safeFileName(file.name)}`;
      setProgress({ loaded: 0, total: file.size, speed: 0 });
      const upload = uploadWithProgress(SOFTWARE_BUCKET, path, file, setProgress);
      cancelRef.current = upload.cancel;
      await upload.promise;
      filePath = path;
      cancelRef.current = null;

      setBusy('Uploading images…');
      const iconPath = icon ? await uploadImage(userId, 'icons', icon) : null;
      const shotPaths: string[] = [];
      shotPaths.push(...await uploadShots(userId, shots, (n, total) => setBusy(`Uploading screenshot ${n} of ${total}…`)));

      setBusy('Saving…');
      const { data, error: insErr } = await supabase.from('software').insert({
        name: name.trim(),
        version: version.trim(),
        summary: summary.trim(),
        description: description.trim() || null,
        changelog: changelog.trim() || null,
        category_id: Number(categoryId),
        os,
        licence,
        homepage: homepage.trim() || null,
        tags: [...new Set(tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 10),
        file_path: filePath,
        file_name: safeFileName(file.name),
        file_size: file.size,
        sha256,
        icon_url: iconPath,
        screenshot_urls: shotPaths,
        uploader_id: userId,
        group_id: groupId || null,
      }).select('id').single();
      if (insErr) throw insErr;
      navigate(`/software/${(data as { id: string }).id}`);
    } catch (err) {
      if (filePath) await supabase.storage.from(SOFTWARE_BUCKET).remove([filePath]);
      setError(errorMessage(err));
    } finally {
      cancelRef.current = null;
      setProgress(null);
      setBusy(null);
    }
  }

  const ready = file && name.trim().length >= 2 && version.trim() && summary.trim().length >= 10 && categoryId && agree;

  return (
    <Box title="Upload Software">
      <div className="notice info">
        Every upload is checked by an admin before it goes public. Please read the <Link to="/rules">upload rules</Link> first.
        Only share software you made, or software whose licence allows redistribution.
      </div>
      <ErrorNotice error={error} />
      <form onSubmit={submit}>
        <div className="form-row">
          <label>File <span className="hint">({ALLOWED_EXTENSIONS.join(' ')} · up to {formatBytes(MAX_FILE_BYTES)})</span></label>
          <input type="file" accept={ALLOWED_EXTENSIONS.join(',')} onChange={(e) => pickFile(e.target.files?.[0] ?? null)} />
          {file && <div className="small muted">{file.name} · {formatBytes(file.size)}</div>}
        </div>
        <div className="two-col">
          <div className="form-row" style={{ flex: 2 }}>
            <label>Program name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
          </div>
          <div className="form-row" style={{ flex: 1 }}>
            <label>Version</label>
            <input type="text" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="e.g. 1.2.0" maxLength={30} required />
          </div>
        </div>
        <div className="form-row">
          <label>Short summary <span className="hint">(10 to 200 characters, shown in lists)</span></label>
          <input type="text" value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={200} required />
        </div>
        <div className="form-row">
          <label>Full description <span className="hint">(optional)</span></label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={10000} />
        </div>
        <div className="form-row">
          <label>What's new in this version <span className="hint">(optional)</span></label>
          <textarea value={changelog} onChange={(e) => setChangelog(e.target.value)} maxLength={10000} style={{ minHeight: 60 }} />
        </div>
        <div className="two-col">
          <div className="form-row">
            <label>Category</label>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
              <option value="">Choose…</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
            </select>
          </div>
          <div className="form-row">
            <label>Licence</label>
            <select value={licence} onChange={(e) => setLicence(e.target.value)}>
              {LICENCES.map((l) => <option key={l}>{l}</option>)}
            </select>
          </div>
        </div>
        <div className="form-row">
          <label>Works on</label>
          <div className="checks">
            {OS_OPTIONS.map((o) => (
              <label key={o}>
                <input type="checkbox" checked={os.includes(o)} onChange={(e) => setOs(e.target.checked ? [...os, o] : os.filter((x) => x !== o))} /> {o}
              </label>
            ))}
          </div>
        </div>
        <div className="two-col">
          <div className="form-row">
            <label>Homepage <span className="hint">(optional)</span></label>
            <input type="url" value={homepage} onChange={(e) => setHomepage(e.target.value)} placeholder="https://" />
          </div>
          <div className="form-row">
            <label>Tags <span className="hint">(comma separated, up to 10)</span></label>
            <input type="text" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="editor, free, portable" />
          </div>
        </div>
        {myGroups.length > 0 && (
          <div className="form-row">
            <label>Add to one of your groups <span className="hint">(optional)</span></label>
            <select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <option value="">No group</option>
              {myGroups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
        )}
        <div className="two-col">
          <div className="form-row">
            <label>Icon <span className="hint">(optional, square image)</span></label>
            <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={(e) => setIcon(e.target.files?.[0] ?? null)} />
          </div>
        </div>
        <div className="form-row">
          <label>Screenshots <span className="hint">(optional, up to 5)</span></label>
          <ScreenshotPicker shots={shots} onChange={setShots} disabled={!!busy} />
        </div>
        <div className="form-row checks">
          <label>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            I made this software, or its licence allows me to share it, and it contains no malware.
          </label>
        </div>
        {busy && (
          <div className="upload-status">
            <div className="row">
              <b>{busy === 'Uploading…' && file ? `Uploading ${file.name}` : busy}</b>
              <span className="spacer" />
              {cancelRef.current && <button type="button" className="btn btn-grey btn-small" onClick={() => cancelRef.current?.()}>Cancel</button>}
            </div>
            {progress && busy === 'Uploading…' && (
              <>
                <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100}
                  aria-valuenow={Math.round((progress.loaded / progress.total) * 100)}>
                  <div className="progress-fill" style={{ width: `${(progress.loaded / progress.total) * 100}%` }} />
                  <span className="progress-text">{Math.floor((progress.loaded / progress.total) * 100)}%</span>
                </div>
                <div className="small muted">
                  {formatBytes(progress.loaded)} of {formatBytes(progress.total)}
                  {progress.speed > 0 && <> · {formatBytes(progress.speed)}/s · about {formatDuration((progress.total - progress.loaded) / progress.speed)} left</>}
                </div>
              </>
            )}
            <div className="small muted">Please keep this page open until the upload finishes.</div>
          </div>
        )}
        <button className="btn btn-green" type="submit" disabled={!ready || !!busy} style={{ fontSize: 13, padding: '7px 18px' }}>
          {busy ? 'Please wait…' : 'Upload Software'}
        </button>
      </form>
    </Box>
  );
}
