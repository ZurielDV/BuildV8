/* Members suggest new categories; admins approve or reject them. */
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { timeAgo } from '../lib/util';
import { Box, Empty, ErrorNotice, Loading, LoginPrompt } from './ui';

interface Suggestion {
  id: string;
  name: string;
  icon: string;
  reason: string | null;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  profiles?: { username: string } | null;
}

const ICONS = ['📦', '🎓', '🔬', '💰', '🏥', '🗺️', '🎧', '📚', '🔤', '🤖', '🧩', '🖨️', '☁️', '🧪', '🏠', '✈️'];
const MAX_PENDING = 3;

function friendly(message: string) {
  if (/category_suggestions/.test(message) && /(does not exist|Could not find)/i.test(message)) {
    return 'Category suggestions aren\'t switched on yet. An admin needs to run supabase/category-suggestions.sql in the Supabase SQL Editor.';
  }
  if (/row-level security/i.test(message)) return `You can have up to ${MAX_PENDING} suggestions waiting at once. Please wait for an admin to review them.`;
  return message;
}

function IconPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="icon-picker">
      {ICONS.map((i) => (
        <button type="button" key={i} className={i === value ? 'on' : ''} onClick={() => onChange(i)} aria-label={`Use ${i}`}>{i}</button>
      ))}
      <input type="text" value={value} maxLength={8} onChange={(e) => onChange(e.target.value)} aria-label="Or type any emoji" title="Or type any emoji" />
    </div>
  );
}

export function SuggestCategory() {
  const { session } = useAuth();
  const [mine, setMine] = useState<Suggestion[] | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('📦');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    const { data, error: err } = await supabase.from('category_suggestions')
      .select('id, name, icon, reason, status, created_at').eq('suggested_by', session.user.id).order('created_at', { ascending: false }).limit(10);
    if (err) setError(friendly(err.message));
    setMine((data ?? []) as Suggestion[]);
  }, [session]);

  useEffect(() => { load(); }, [load]);

  if (!session) return <Box title="Suggest a Category"><LoginPrompt what="suggest a new category" /></Box>;

  const pending = (mine ?? []).filter((s) => s.status === 'pending').length;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null); setSent(false);
    if (name.trim().length < 2) { setError('Give the category a name of at least 2 characters.'); return; }
    setBusy(true);
    const { error: err } = await supabase.from('category_suggestions').insert({
      name: name.trim(), icon: icon.trim() || '📦', reason: reason.trim() || null, suggested_by: session!.user.id,
    });
    setBusy(false);
    if (err) { setError(friendly(err.message)); return; }
    setName(''); setReason(''); setIcon('📦'); setSent(true);
    load();
  }

  async function withdraw(id: string) {
    const { error: err } = await supabase.from('category_suggestions').delete().eq('id', id);
    if (err) setError(friendly(err.message)); else load();
  }

  return (
    <Box title="Suggest a Category">
      <p className="small muted">Can't find the right home for a program? Suggest a new category. An admin will look at it, and once it's approved it appears for everyone.</p>
      <ErrorNotice error={error} />
      {sent && <div className="notice ok">Thanks! Your suggestion is waiting for an admin to review it.</div>}
      <form className="suggest-form" onSubmit={submit}>
        <div className="form-row">
          <label htmlFor="sg-name">Category name</label>
          <input id="sg-name" type="text" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="e.g. Education" required />
        </div>
        <div className="form-row">
          <label>Icon <span className="hint">(pick one, or type any emoji in the last box)</span></label>
          <IconPicker value={icon} onChange={setIcon} />
        </div>
        <div className="form-row">
          <label htmlFor="sg-reason">Why is it needed? <span className="hint">(optional)</span></label>
          <textarea id="sg-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="What kind of programs would go here?" style={{ minHeight: 50 }} />
        </div>
        <button className="btn btn-green" type="submit" disabled={busy || pending >= MAX_PENDING}>
          {busy ? 'Sending…' : 'Send Suggestion'}
        </button>
        {pending >= MAX_PENDING && <span className="small muted"> You have {MAX_PENDING} suggestions waiting. Wait for a review before sending more.</span>}
      </form>
      {mine && mine.length > 0 && (
        <>
          <h3 className="mt">Your suggestions</h3>
          <ul className="suggest-list">
            {mine.map((s) => (
              <li key={s.id}>
                <span className="suggest-icon">{s.icon}</span>
                <b>{s.name}</b>
                <span className={`badge ${s.status}`}>{s.status}</span>
                <span className="small muted">{timeAgo(s.created_at)}</span>
                {s.status === 'pending' && <button className="btn btn-grey btn-small" type="button" onClick={() => withdraw(s.id)}>Withdraw</button>}
              </li>
            ))}
          </ul>
        </>
      )}
    </Box>
  );
}

function ReviewRow({ s, onDone, onError }: { s: Suggestion; onDone: () => void; onError: (m: string) => void }) {
  const [name, setName] = useState(s.name);
  const [icon, setIcon] = useState(s.icon);
  const [busy, setBusy] = useState(false);

  async function review(approve: boolean) {
    if (!approve && !window.confirm(`Reject the "${s.name}" suggestion?`)) return;
    setBusy(true);
    const { error } = await supabase.rpc('review_category_suggestion', {
      suggestion: s.id, approve, final_name: approve ? name : null, final_icon: approve ? icon : null,
    });
    setBusy(false);
    if (error) onError(friendly(error.message)); else onDone();
  }

  return (
    <div className="review-row">
      <div className="review-fields">
        <input className="review-icon" type="text" value={icon} maxLength={8} onChange={(e) => setIcon(e.target.value)} aria-label="Icon" />
        <input type="text" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} aria-label="Category name" />
      </div>
      <div className="small muted">
        Suggested by <b>{s.profiles?.username ?? 'someone'}</b> {timeAgo(s.created_at)}
        {s.reason && <>: “{s.reason}”</>}
      </div>
      <div className="row" style={{ gap: 6 }}>
        <button className="btn btn-green btn-small" disabled={busy} onClick={() => review(true)}>Approve</button>
        <button className="btn btn-red btn-small" disabled={busy} onClick={() => review(false)}>Reject</button>
      </div>
    </div>
  );
}

export function AdminCategorySuggestions() {
  const [rows, setRows] = useState<Suggestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from('category_suggestions')
      .select('id, name, icon, reason, status, created_at, profiles!category_suggestions_suggested_by_fkey(username)')
      .eq('status', 'pending').order('created_at');
    if (err) setError(friendly(err.message));
    setRows((data ?? []) as unknown as Suggestion[]);
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <Box title={`Category Suggestions${rows?.length ? ` (${rows.length})` : ''}`}>
      <ErrorNotice error={error} />
      {note && <div className="notice ok">{note}</div>}
      {rows === null ? <Loading /> : rows.length === 0 ? <Empty>No category suggestions waiting.</Empty> : (
        <>
          <p className="small muted">You can tidy up the name or icon before approving. Approved categories appear at the end of the list straight away.</p>
          {rows.map((s) => (
            <ReviewRow key={s.id} s={s} onError={(m) => { setNote(null); setError(m); }}
              onDone={() => { setError(null); setNote('Done. Reload the page to see a new category in the sidebar.'); load(); }} />
          ))}
        </>
      )}
    </Box>
  );
}
