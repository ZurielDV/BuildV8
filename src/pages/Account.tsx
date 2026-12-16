import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Avatar, Box, Empty, ErrorNotice, Loading, SOFTWARE_SELECT, SoftwareRow } from '../components/ui';
import { useAuth } from '../lib/auth';
import { IMAGE_BUCKET, isConfigured, supabase } from '../lib/supabase';
import type { Group, Profile, Software } from '../lib/types';
import { errorMessage, formatDate, safeFileName } from '../lib/util';

export function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (err) setError(err.message); else navigate('/');
  }

  return (
    <Box title="Log In">
      <form className="form-narrow" onSubmit={submit}>
        <ErrorNotice error={error} />
        <div className="form-row"><label>Email</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></div>
        <div className="form-row"><label>Password</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></div>
        <div className="row">
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Logging in…' : 'Log In'}</button>
          <span className="spacer" />
          <Link to="/forgot" className="small">Forgot password?</Link>
        </div>
        <p className="mt small">New here? <Link to="/signup">Create a free account</Link>.</p>
      </form>
    </Box>
  );
}

export function Signup() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
      setError('Usernames are 3 to 24 characters: letters, numbers and underscores only.');
      return;
    }
    setBusy(true);
    const { data: taken } = await supabase.from('profiles').select('id').ilike('username', username.replace(/_/g, '\\_')).maybeSingle();
    if (taken) { setBusy(false); setError('That username is taken. Try another.'); return; }
    const { error: err } = await supabase.auth.signUp({
      email, password, options: { data: { username }, emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (err) setError(err.message); else setDone(true);
  }

  if (done) return <Box title="Check Your Email"><div className="notice ok">Nearly there! We've sent a confirmation link to <b>{email}</b>. Click it to activate your account.</div></Box>;

  return (
    <Box title="Join Build V8 (It's Free!)">
      <form className="form-narrow" onSubmit={submit}>
        <ErrorNotice error={error} />
        <div className="form-row"><label>Username <span className="hint">(letters, numbers, _)</span></label><input type="text" value={username} onChange={(e) => setUsername(e.target.value)} maxLength={24} required autoComplete="username" /></div>
        <div className="form-row"><label>Email</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></div>
        <div className="form-row"><label>Password <span className="hint">(at least 8 characters)</span></label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required autoComplete="new-password" /></div>
        <p className="small muted">By joining you agree to the <Link to="/rules">rules</Link> and <Link to="/privacy">privacy policy</Link>.</p>
        <button className="btn btn-green" type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Create My Account'}</button>
        <p className="mt small">Already a member? <Link to="/login">Log in</Link>.</p>
      </form>
    </Box>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    setSent(true);
  }
  return (
    <Box title="Forgotten Password">
      <form className="form-narrow" onSubmit={submit}>
        {sent ? <div className="notice ok">If that email has an account, a reset link is on its way.</div> : (
          <>
            <div className="form-row"><label>Email</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
            <button className="btn" type="submit">Send Reset Link</button>
          </>
        )}
      </form>
    </Box>
  );
}

export function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const { error: err } = await supabase.auth.updateUser({ password });
    if (err) setError(err.message); else navigate('/');
  }
  return (
    <Box title="Choose a New Password">
      <form className="form-narrow" onSubmit={submit}>
        <ErrorNotice error={error} />
        <div className="form-row"><label>New password</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required autoComplete="new-password" /></div>
        <button className="btn" type="submit">Save Password</button>
      </form>
    </Box>
  );
}

export function UserProfile() {
  const { username } = useParams();
  const { profile: me, refreshProfile } = useAuth();
  const [user, setUser] = useState<Profile | null | undefined>(undefined);
  const [uploads, setUploads] = useState<Software[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [editing, setEditing] = useState(false);
  const [bio, setBio] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isConfigured) { setUser(null); return; }
    (async () => {
      const { data } = await supabase.from('profiles').select('*').ilike('username', (username ?? '').replace(/[%_\\]/g, '\\$&')).maybeSingle();
      const p = data as Profile | null;
      setUser(p);
      if (!p) return;
      setBio(p.bio ?? '');
      const [{ data: s }, { data: g }] = await Promise.all([
        supabase.from('software').select(SOFTWARE_SELECT).eq('uploader_id', p.id).order('created_at', { ascending: false }),
        supabase.from('group_members').select('groups(*)').eq('user_id', p.id),
      ]);
      setUploads((s ?? []) as Software[]);
      setGroups(((g ?? []) as unknown as { groups: Group }[]).map((r) => r.groups).filter(Boolean));
    })();
  }, [username]);

  if (user === undefined) return <Loading />;
  if (user === null) return <Box title="User not found">No one goes by that name here.</Box>;
  const isMe = me?.id === user.id;

  async function saveBio(e: FormEvent) {
    e.preventDefault();
    const { error: err } = await supabase.from('profiles').update({ bio: bio.trim() || null }).eq('id', user!.id);
    if (err) setError(err.message);
    else { setUser({ ...user!, bio: bio.trim() || null }); setEditing(false); }
  }

  async function changeAvatar(f: File | undefined) {
    if (!f) return;
    try {
      if (!f.type.startsWith('image/') || f.size > 2 * 1024 * 1024) throw new Error('Avatars must be images under 2 MB.');
      const path = `${user!.id}/avatars/${crypto.randomUUID()}-${safeFileName(f.name)}`;
      const { error: up } = await supabase.storage.from(IMAGE_BUCKET).upload(path, f, { contentType: f.type });
      if (up) throw up;
      const { error: err } = await supabase.from('profiles').update({ avatar_url: path }).eq('id', user!.id);
      if (err) throw err;
      setUser({ ...user!, avatar_url: path });
      refreshProfile();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <>
      <ErrorNotice error={error} />
      <div className="box">
        <div className="group-head">
          <Avatar username={user.username} url={user.avatar_url} big />
          <div className="grow">
            <h1 style={{ marginBottom: 0 }}>{user.username} {user.is_admin && <span className="badge admin">Staff</span>}</h1>
            <div className="small muted">Member since {formatDate(user.created_at)} · {uploads.filter((u) => u.status === 'approved').length} uploads</div>
            {editing ? (
              <form onSubmit={saveBio} className="mt">
                <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={500} style={{ minHeight: 60 }} />
                <div className="row mt"><button className="btn btn-small" type="submit">Save</button><button className="btn btn-grey btn-small" type="button" onClick={() => setEditing(false)}>Cancel</button></div>
              </form>
            ) : <p className="mt prewrap">{user.bio || <span className="muted">No bio yet.</span>}</p>}
            {isMe && !editing && (
              <div className="row">
                <button className="btn btn-grey btn-small" onClick={() => setEditing(true)}>Edit bio</button>
                <label className="btn btn-grey btn-small">Change avatar<input type="file" accept="image/*" hidden onChange={(e) => changeAvatar(e.target.files?.[0])} /></label>
              </div>
            )}
          </div>
        </div>
      </div>
      <Box title={isMe ? 'My Uploads' : 'Uploads'} bodyless>
        {uploads.length ? uploads.map((s) => <SoftwareRow key={s.id} sw={s} />) : <Empty>No uploads yet.</Empty>}
      </Box>
      <Box title="Groups" bodyless>
        <ul className="ranked">
          {groups.map((g) => <li key={g.id}><Link className="grow" to={`/groups/${g.slug}`}>{g.name}</Link>{g.is_private && <span className="badge private">Private</span>}</li>)}
          {!groups.length && <li className="muted">Not in any groups yet.</li>}
        </ul>
      </Box>
    </>
  );
}
