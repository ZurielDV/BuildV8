import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Avatar, Box, Empty, ErrorNotice, Loading, LoginPrompt, SOFTWARE_SELECT, SoftwareIcon, Stars } from '../components/ui';
import { savedShots, ScreenshotPicker, Shot, uploadShots } from '../components/ScreenshotPicker';
import { useAuth } from '../lib/auth';
import { IMAGE_BUCKET, imageUrl, isConfigured, SOFTWARE_BUCKET, supabase } from '../lib/supabase';
import type { Comment, Software } from '../lib/types';
import { errorMessage, formatBytes, formatDate, formatNumber, timeAgo } from '../lib/util';

export default function SoftwareDetail() {
  const { id } = useParams();
  const { session, profile } = useAuth();
  const navigate = useNavigate();
  const [sw, setSw] = useState<Software | null | undefined>(undefined);
  const [groupName, setGroupName] = useState<{ slug: string; name: string } | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [myRating, setMyRating] = useState(0);
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [editShots, setEditShots] = useState<Shot[] | null>(null);
  const [savingShots, setSavingShots] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isConfigured || !id) { setSw(null); return; }
    const { data, error: loadError } = await supabase.from('software').select(SOFTWARE_SELECT).eq('id', id).maybeSingle();
    if (loadError) setError(`Couldn't load this program: ${loadError.message}`);
    const s = data as Software | null;
    setSw(s);
    if (!s) return;
    const [{ data: c }, g] = await Promise.all([
      supabase.from('comments').select('*, profiles!comments_author_id_fkey(username, avatar_url)').eq('software_id', s.id).order('created_at'),
      s.group_id ? supabase.from('groups').select('slug, name').eq('id', s.group_id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    setComments((c ?? []) as Comment[]);
    setGroupName((g.data as { slug: string; name: string } | null) ?? null);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!session || !id) return;
    supabase.from('ratings').select('stars').eq('software_id', id).eq('user_id', session.user.id).maybeSingle()
      .then(({ data }) => setMyRating((data as { stars: number } | null)?.stars ?? 0));
  }, [session, id]);

  if (sw === undefined) return <Loading />;
  if (sw === null && error) return <ErrorNotice error={error} />;
  if (sw === null) return <Box title="Not found">This program doesn't exist, or it's still waiting for approval. <Link to="/">Back to the home page</Link>.</Box>;

  const isOwner = session?.user.id === sw.uploader_id;
  const isAdmin = profile?.is_admin ?? false;

  async function download() {
    if (!sw) return;
    setError(null);
    setDownloading(true);
    try {
      const { data, error: e } = await supabase.storage.from(SOFTWARE_BUCKET)
        .createSignedUrl(sw.file_path, 120, { download: sw.file_name });
      if (e || !data) throw e ?? new Error('Could not prepare the download.');
      if (sw.status === 'approved') {
        await supabase.rpc('record_download', { sid: sw.id });
        setSw({ ...sw, download_count: sw.download_count + 1 });
      }
      window.location.href = data.signedUrl;
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setDownloading(false);
    }
  }

  async function rate(stars: number) {
    if (!session || !sw) return;
    setMyRating(stars);
    const { error: e } = await supabase.from('ratings').upsert({ software_id: sw.id, user_id: session.user.id, stars });
    if (e) setError(e.message); else load();
  }

  async function postComment(e: FormEvent) {
    e.preventDefault();
    if (!session || !sw || !body.trim()) return;
    const { error: err } = await supabase.from('comments').insert({ software_id: sw.id, author_id: session.user.id, body: body.trim() });
    if (err) setError(err.message); else { setBody(''); load(); }
  }

  async function deleteComment(cid: string) {
    await supabase.from('comments').delete().eq('id', cid);
    load();
  }

  async function moderate(status: 'approved' | 'rejected') {
    if (!sw) return;
    const reason = status === 'rejected' ? window.prompt('Reason for rejecting (shown to the uploader):') ?? '' : null;
    const { error: e } = await supabase.rpc('moderate_software', { sid: sw.id, new_status: status, reason });
    if (e) setError(e.message); else load();
  }

  async function toggleEditorsPick() {
    if (!sw) return;
    const { error: e } = await supabase.rpc('set_editors_pick', { sid: sw.id, pick: !sw.is_editors_pick });
    if (e) setError(e.message); else load();
  }

  async function saveScreenshots() {
    if (!sw || !session || !editShots) return;
    setError(null);
    try {
      const paths = await uploadShots(session.user.id, editShots, (n, total) => setSavingShots(`Uploading ${n} of ${total}…`));
      setSavingShots('Saving…');
      const { error: e } = await supabase.from('software').update({ screenshot_urls: paths }).eq('id', sw.id);
      if (e) throw e;
      // Tidy up images that were taken out (only works for your own images, which is fine).
      const removed = sw.screenshot_urls.filter((p) => !paths.includes(p) && p.startsWith(`${session.user.id}/`));
      if (removed.length) await supabase.storage.from(IMAGE_BUCKET).remove(removed);
      setSw({ ...sw, screenshot_urls: paths });
      setEditShots(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSavingShots(null);
    }
  }

  async function remove() {
    if (!sw || !window.confirm(`Delete ${sw.name} for good? This removes the file too.`)) return;
    await supabase.storage.from(SOFTWARE_BUCKET).remove([sw.file_path]);
    const { error: e } = await supabase.from('software').delete().eq('id', sw.id);
    if (e) setError(e.message); else navigate('/');
  }

  return (
    <>
      <ErrorNotice error={error} />
      {sw.status === 'pending' && <div className="notice warn">This file is <b>waiting for review</b>. Only you and the admins can see it until it's approved.</div>}
      {sw.status === 'rejected' && <div className="notice error">This file was <b>rejected</b>{sw.reject_reason ? `: ${sw.reject_reason}` : '.'}</div>}

      <div className="box">
        <div className="box-body">
          <div className="detail-head">
            <SoftwareIcon sw={sw} big />
            <div className="grow">
              <h1 style={{ marginBottom: 2 }}>{sw.name} <span className="sw-version" style={{ fontSize: 14 }}>{sw.version}</span></h1>
              <div className="row small">
                <Stars value={sw.rating_avg} count={sw.rating_count} />
                <span className="muted">({sw.rating_count} rating{sw.rating_count === 1 ? '' : 's'})</span>
                {sw.is_editors_pick && <span className="badge owner">Editor's Pick</span>}
              </div>
              <p className="mt">{sw.summary}</p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <button className="btn btn-download" onClick={download} disabled={downloading}>
                <span className="arrow">⬇</span>
                <span>Download Now<small>{formatBytes(sw.file_size)} · {sw.file_name.split('.').slice(1).join('.').toUpperCase()}</small></span>
              </button>
              <div className="small muted mt">{formatNumber(sw.download_count)} downloads</div>
            </div>
          </div>
        </div>
      </div>

      <div className="two-col">
        <Box title="Details">
          <table className="facts">
            <tbody>
              <tr><th>Category</th><td>{sw.categories && <Link to={`/category/${sw.categories.slug}`}>{sw.categories.name}</Link>}</td></tr>
              <tr><th>Licence</th><td>{sw.licence}</td></tr>
              <tr><th>Works on</th><td>{sw.os.join(', ') || 'Not specified'}</td></tr>
              <tr><th>File</th><td>{sw.file_name} ({formatBytes(sw.file_size)})</td></tr>
              <tr><th>Uploaded by</th><td>{sw.profiles && <Link to={`/user/${sw.profiles.username}`}>{sw.profiles.username}</Link>}</td></tr>
              {groupName && <tr><th>Group</th><td><Link to={`/groups/${groupName.slug}`}>{groupName.name}</Link></td></tr>}
              <tr><th>Added</th><td>{formatDate(sw.created_at)}</td></tr>
              <tr><th>Updated</th><td>{formatDate(sw.updated_at)}</td></tr>
              {sw.homepage && <tr><th>Homepage</th><td><a href={sw.homepage} target="_blank" rel="noopener noreferrer nofollow">{sw.homepage}</a></td></tr>}
              <tr><th>SHA-256</th><td><div className="checksum">{sw.sha256}</div></td></tr>
            </tbody>
          </table>
          {sw.tags.length > 0 && (
            <p className="mt small">Tags: {sw.tags.map((t) => <Link key={t} to={`/search?tag=${encodeURIComponent(t)}`} style={{ marginRight: 6 }}>{t}</Link>)}</p>
          )}
        </Box>
        <Box title="Your Rating">
          {session ? (
            sw.status === 'approved' ? (
              <>
                <div className="stars input">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} className={n <= myRating ? 'on' : ''} onClick={() => rate(n)} aria-label={`${n} star${n === 1 ? '' : 's'}`}>★</button>
                  ))}
                </div>
                <p className="small muted">{myRating ? 'Thanks! Click again to change your rating.' : 'Click a star to rate this program.'}</p>
              </>
            ) : <p className="muted">Ratings open once the file is approved.</p>
          ) : <LoginPrompt what="rate this program" />}
          <hr style={{ border: 0, borderTop: '1px dotted #c8d6e5' }} />
          <p className="small">
            Something wrong with this file?{' '}
            {session ? <a href="#" onClick={(e) => { e.preventDefault(); setShowReport((v) => !v); }}>Report it</a> : <Link to="/login">Log in to report it</Link>}.
          </p>
          {showReport && <ReportForm softwareId={sw.id} onDone={() => setShowReport(false)} />}
          {(isOwner || isAdmin) && (
            <div className="row mt">
              {isAdmin && sw.status !== 'approved' && <button className="btn btn-green btn-small" onClick={() => moderate('approved')}>Approve</button>}
              {isAdmin && sw.status !== 'rejected' && <button className="btn btn-red btn-small" onClick={() => moderate('rejected')}>Reject</button>}
              {isAdmin && sw.status === 'approved' && <button className="btn btn-orange btn-small" onClick={toggleEditorsPick}>{sw.is_editors_pick ? "Remove Editor's Pick" : "Make Editor's Pick"}</button>}
              <button className="btn btn-grey btn-small" onClick={remove}>Delete</button>
            </div>
          )}
        </Box>
      </div>

      {(sw.screenshot_urls.length > 0 || isOwner || isAdmin) && (
        <Box
          title={`Screenshots${sw.screenshot_urls.length ? ` (${sw.screenshot_urls.length})` : ''}`}
          right={(isOwner || isAdmin) && !editShots && (
            <button className="btn btn-grey btn-small" onClick={() => setEditShots(savedShots(sw.screenshot_urls))}>Edit screenshots</button>
          )}
        >
          {editShots ? (
            <>
              <ScreenshotPicker shots={editShots} onChange={setEditShots} disabled={!!savingShots} />
              <div className="row mt">
                <button className="btn btn-green btn-small" onClick={saveScreenshots} disabled={!!savingShots}>{savingShots ?? 'Save screenshots'}</button>
                <button className="btn btn-grey btn-small" onClick={() => setEditShots(null)} disabled={!!savingShots}>Cancel</button>
              </div>
            </>
          ) : sw.screenshot_urls.length ? (
            <div className="shots">
              {sw.screenshot_urls.map((u) => {
                const src = imageUrl(u);
                return src ? <a key={u} href={src} target="_blank" rel="noopener noreferrer"><img src={src} alt={`${sw.name} screenshot`} /></a> : null;
              })}
            </div>
          ) : (
            <p className="muted">No screenshots yet. Click <b>Edit screenshots</b> to add some.</p>
          )}
        </Box>
      )}

      {sw.description && <Box title="Description"><div className="prewrap">{sw.description}</div></Box>}
      {sw.changelog && <Box title="What's New"><div className="prewrap">{sw.changelog}</div></Box>}

      <Box title={`Comments (${comments.length})`} bodyless>
        {comments.length ? comments.map((c) => (
          <div className="post" key={c.id}>
            <Avatar username={c.profiles?.username} url={c.profiles?.avatar_url} />
            <div style={{ flex: 1 }}>
              <Link className="post-author" to={`/user/${c.profiles?.username}`}>{c.profiles?.username}</Link>
              <span className="post-time">{timeAgo(c.created_at)}</span>
              {(c.author_id === session?.user.id || isAdmin) && (
                <a href="#" className="small" style={{ float: 'right' }} onClick={(e) => { e.preventDefault(); deleteComment(c.id); }}>delete</a>
              )}
              <div className="prewrap">{c.body}</div>
            </div>
          </div>
        )) : <Empty>No comments yet. Be the first to say something!</Empty>}
        <div className="box-body" style={{ borderTop: '1px solid #e1e9f2' }}>
          {!session ? <LoginPrompt what="leave a comment" /> : sw.status !== 'approved' ? <p className="muted">Comments open once the file is approved.</p> : (
            <form onSubmit={postComment}>
              <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="What do you think of this program?" maxLength={3000} />
              <div className="right mt"><button className="btn" type="submit" disabled={!body.trim()}>Post Comment</button></div>
            </form>
          )}
        </div>
      </Box>
    </>
  );
}

export function ReportForm({ softwareId, onDone }: { softwareId: string; onDone: () => void }) {
  const { session } = useAuth();
  const [reason, setReason] = useState('malware');
  const [details, setDetails] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    const { error } = await supabase.from('reports').insert({ software_id: softwareId, reporter_id: session.user.id, reason, details: details.trim() || null });
    if (error) setStatus(error.message);
    else { setStatus('Thanks. An admin will look at it soon.'); setTimeout(onDone, 2000); }
  }

  return (
    <form onSubmit={submit} className="mt">
      {status && <div className="notice info">{status}</div>}
      <div className="form-row">
        <label>Reason</label>
        <select value={reason} onChange={(e) => setReason(e.target.value)}>
          <option value="malware">Malware or virus</option>
          <option value="copyright">Copyright / not allowed to share</option>
          <option value="broken">Broken or fake file</option>
          <option value="spam">Spam</option>
          <option value="other">Something else</option>
        </select>
      </div>
      <div className="form-row">
        <label>Details <span className="hint">(optional)</span></label>
        <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={2000} style={{ minHeight: 60 }} />
      </div>
      <button className="btn btn-red btn-small" type="submit">Send Report</button>
    </form>
  );
}
