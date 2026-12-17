import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Avatar, Box, Empty, ErrorNotice, Loading, LoginPrompt, SOFTWARE_SELECT, SoftwareRow } from '../components/ui';
import { useAuth } from '../lib/auth';
import { imageUrl, isConfigured, supabase } from '../lib/supabase';
import type { Discussion, Group, GroupMember, GroupRole, Reply, Software } from '../lib/types';
import { errorMessage, formatDate, slugify, timeAgo } from '../lib/util';

function GroupIcon({ group, big }: { group: Pick<Group, 'icon_url' | 'name'>; big?: boolean }) {
  const src = imageUrl(group.icon_url);
  return (
    <div className={`sw-icon${big ? ' big' : ''}`}>
      {src ? <img src={src} alt="" /> : <span>👥</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Group directory
// ---------------------------------------------------------------------------
export function GroupsList() {
  const { session } = useAuth();
  const [groups, setGroups] = useState<(Group & { group_members: { count: number }[] })[] | null>(null);
  const [mine, setMine] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!isConfigured) { setGroups([]); return; }
    supabase.from('groups').select('*, group_members(count)').order('created_at', { ascending: false }).limit(100)
      .then(({ data }) => setGroups((data ?? []) as (Group & { group_members: { count: number }[] })[]));
  }, []);

  useEffect(() => {
    if (!session) return;
    supabase.from('group_members').select('group_id').eq('user_id', session.user.id)
      .then(({ data }) => setMine(new Set(((data ?? []) as { group_id: string }[]).map((r) => r.group_id))));
  }, [session]);

  return (
    <>
      <div className="box">
        <div className="hero">
          <div className="hero-text">
            <h1>Groups</h1>
            <p>Start a project, invite your team and talk shop. Groups can share their own files and run their own discussion boards.</p>
            {session ? <Link className="btn btn-orange" to="/groups/new">Create a Group</Link> : <LoginPrompt what="create or join groups" />}
          </div>
        </div>
      </div>
      <Box title="All Groups" bodyless>
        {groups === null ? <Loading /> : groups.length ? (
          groups.map((g) => (
            <div className="sw-row" key={g.id}>
              <GroupIcon group={g} />
              <div className="sw-info">
                <Link className="sw-name" to={`/groups/${g.slug}`}>{g.name}</Link>{' '}
                {g.is_private && <span className="badge private">Private</span>}{' '}
                {mine.has(g.id) && <span className="badge approved">Joined</span>}
                <div>{g.description ? g.description.slice(0, 160) + (g.description.length > 160 ? '…' : '') : <span className="muted">No description.</span>}</div>
                <div className="sw-meta">{g.group_members?.[0]?.count ?? 0} members · Started {formatDate(g.created_at)}</div>
              </div>
            </div>
          ))
        ) : <Empty>No groups yet. Why not start the first one?</Empty>}
      </Box>
    </>
  );
}

// ---------------------------------------------------------------------------
// Create a group
// ---------------------------------------------------------------------------
export function NewGroup() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) return <Box title="Create a Group"><LoginPrompt what="create a group" /></Box>;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const { error: err } = await supabase.from('groups').insert({
      name: name.trim(), slug, description: description.trim() || null, is_private: isPrivate, owner_id: session!.user.id,
    });
    if (err) setError(err.code === '23505' ? 'That web address is already taken. Try another.' : err.message);
    else navigate(`/groups/${slug}`);
  }

  return (
    <Box title="Create a Group">
      <form className="form-narrow" style={{ maxWidth: 520 }} onSubmit={submit}>
        <ErrorNotice error={error} />
        <div className="form-row">
          <label>Group name</label>
          <input type="text" value={name} maxLength={60} required onChange={(e) => { setName(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)); }} />
        </div>
        <div className="form-row">
          <label>Web address <span className="hint">(lowercase letters, numbers and dashes)</span></label>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <span className="muted small">/groups/</span>
            <input type="text" value={slug} required pattern="[a-z0-9-]{3,40}" onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }} />
          </div>
        </div>
        <div className="form-row">
          <label>What's it about?</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
        </div>
        <div className="form-row checks">
          <label><input type="radio" checked={!isPrivate} onChange={() => setIsPrivate(false)} /> <b>Public</b>: anyone can see it and join</label>
          <label><input type="radio" checked={isPrivate} onChange={() => setIsPrivate(true)} /> <b>Private</b>: invite only, hidden from non-members</label>
        </div>
        <button className="btn btn-orange" type="submit">Create Group</button>
      </form>
    </Box>
  );
}

// ---------------------------------------------------------------------------
// A single group
// ---------------------------------------------------------------------------
type Tab = 'overview' | 'discussions' | 'members' | 'files';

export function GroupPage() {
  const { slug } = useParams();
  const { session } = useAuth();
  const navigate = useNavigate();
  const [group, setGroup] = useState<Group | null | undefined>(undefined);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [tab, setTab] = useState<Tab>('overview');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isConfigured) { setGroup(null); return; }
    const { data } = await supabase.from('groups').select('*').eq('slug', slug ?? '').maybeSingle();
    const g = data as Group | null;
    setGroup(g);
    if (!g) return;
    const { data: m } = await supabase.from('group_members').select('*, profiles!group_members_user_id_fkey(username, avatar_url)').eq('group_id', g.id).order('joined_at');
    setMembers((m ?? []) as GroupMember[]);
  }, [slug]);

  useEffect(() => { load(); }, [load]);

  if (group === undefined) return <Loading />;
  if (group === null) return <Box title="Group not found">This group doesn't exist, or it's private. <Link to="/groups">See all groups</Link>.</Box>;

  const myRole: GroupRole | null = members.find((m) => m.user_id === session?.user.id)?.role ?? null;
  const canManage = myRole === 'owner' || myRole === 'admin';

  async function rpc(fn: string, args: Record<string, unknown>, after?: () => void) {
    setError(null);
    const { error: err } = await supabase.rpc(fn, args);
    if (err) setError(err.message); else { after?.(); load(); }
  }

  async function deleteGroup() {
    if (!window.confirm(`Delete "${group!.name}" and all its discussions? This can't be undone.`)) return;
    const { error: err } = await supabase.from('groups').delete().eq('id', group!.id);
    if (err) setError(err.message); else navigate('/groups');
  }

  return (
    <>
      <ErrorNotice error={error} />
      <div className="box">
        <div className="group-head">
          <GroupIcon group={group} big />
          <div className="grow">
            <h1 style={{ marginBottom: 0 }}>{group.name} {group.is_private && <span className="badge private">Private</span>}</h1>
            <div className="small muted">{members.length} member{members.length === 1 ? '' : 's'} · Started {formatDate(group.created_at)}</div>
          </div>
          <div className="row">
            {!session ? <Link className="btn btn-green" to="/login">Log in to join</Link>
              : !myRole && !group.is_private ? <button className="btn btn-green" onClick={() => rpc('join_public_group', { gid: group.id })}>Join Group</button>
              : myRole && myRole !== 'owner' ? <button className="btn btn-grey btn-small" onClick={() => rpc('leave_group', { gid: group.id })}>Leave</button>
              : null}
          </div>
        </div>
        <div className="subtabs">
          {(['overview', 'discussions', 'members', 'files'] as Tab[]).map((t) => (
            <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
        <div className="box-body">
          {!myRole && group.is_private && session && <PendingInviteNotice groupId={group.id} onAccepted={load} />}
          {tab === 'overview' && <GroupOverview group={group} canManage={canManage} isOwner={myRole === 'owner'} onSaved={load} onDelete={deleteGroup} />}
          {tab === 'discussions' && <DiscussionList group={group} isMember={!!myRole} />}
          {tab === 'members' && (
            <MemberList group={group} members={members} myRole={myRole}
              onRole={(uid, role) => rpc('set_member_role', { gid: group.id, member: uid, new_role: role })}
              onRemove={(uid) => rpc('remove_member', { gid: group.id, member: uid })}
              onInvite={(username, done) => rpc('invite_to_group', { gid: group.id, invitee_username: username }, done)} />
          )}
          {tab === 'files' && <GroupFiles group={group} isMember={!!myRole} />}
        </div>
      </div>
    </>
  );
}

function PendingInviteNotice({ groupId, onAccepted }: { groupId: string; onAccepted: () => void }) {
  const { session } = useAuth();
  const [inviteId, setInviteId] = useState<string | null>(null);
  useEffect(() => {
    supabase.from('group_invites').select('id').eq('group_id', groupId).eq('invitee_id', session!.user.id).eq('status', 'pending').maybeSingle()
      .then(({ data }) => setInviteId((data as { id: string } | null)?.id ?? null));
  }, [groupId, session]);
  if (!inviteId) return null;
  async function respond(accept: boolean) {
    await supabase.rpc('respond_to_invite', { invite: inviteId, accept });
    setInviteId(null);
    onAccepted();
  }
  return (
    <div className="notice info row">
      You've been invited to join this group.
      <span className="spacer" />
      <button className="btn btn-green btn-small" onClick={() => respond(true)}>Accept</button>
      <button className="btn btn-grey btn-small" onClick={() => respond(false)}>Decline</button>
    </div>
  );
}

function GroupOverview({ group, canManage, isOwner, onSaved, onDelete }: {
  group: Group; canManage: boolean; isOwner: boolean; onSaved: () => void; onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description ?? '');
  const [isPrivate, setIsPrivate] = useState(group.is_private);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    const { error: err } = await supabase.from('groups').update({ name: name.trim(), description: description.trim() || null, is_private: isPrivate }).eq('id', group.id);
    if (err) setError(err.message); else { setEditing(false); onSaved(); }
  }

  if (editing) {
    return (
      <form onSubmit={save}>
        <ErrorNotice error={error} />
        <div className="form-row"><label>Name</label><input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required /></div>
        <div className="form-row"><label>Description</label><textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} /></div>
        <div className="form-row checks"><label><input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} /> Private (invite only)</label></div>
        <div className="row"><button className="btn" type="submit">Save</button><button className="btn btn-grey" type="button" onClick={() => setEditing(false)}>Cancel</button></div>
      </form>
    );
  }

  return (
    <>
      <div className="prewrap">{group.description || <span className="muted">No description yet.</span>}</div>
      {canManage && (
        <div className="row mt">
          <button className="btn btn-grey btn-small" onClick={() => setEditing(true)}>Edit group</button>
          {isOwner && <button className="btn btn-red btn-small" onClick={onDelete}>Delete group</button>}
        </div>
      )}
    </>
  );
}

function MemberList({ group, members, myRole, onRole, onRemove, onInvite }: {
  group: Group; members: GroupMember[]; myRole: GroupRole | null;
  onRole: (uid: string, role: 'admin' | 'member') => void;
  onRemove: (uid: string) => void;
  onInvite: (username: string, done: () => void) => void;
}) {
  const [username, setUsername] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const canManage = myRole === 'owner' || myRole === 'admin';

  return (
    <>
      {canManage && (
        <form className="row" style={{ marginBottom: 10 }} onSubmit={(e) => {
          e.preventDefault();
          const u = username.trim();
          if (u) onInvite(u, () => { setSent(u); setUsername(''); });
        }}>
          <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username to invite" style={{ flex: 1, minWidth: 150 }} />
          <button className="btn btn-orange" type="submit">Send Invite</button>
          {sent && <span className="small" style={{ color: '#2d6b07' }}>Invite sent to {sent}!</span>}
        </form>
      )}
      <table className="table">
        <thead><tr><th></th><th>Member</th><th>Role</th><th>Joined</th>{canManage && <th></th>}</tr></thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.user_id}>
              <td style={{ width: 46 }}><Avatar username={m.profiles?.username} url={m.profiles?.avatar_url} /></td>
              <td><Link to={`/user/${m.profiles?.username}`}><b>{m.profiles?.username}</b></Link></td>
              <td>{m.role === 'member' ? 'Member' : <span className={`badge ${m.role}`}>{m.role}</span>}</td>
              <td className="small">{formatDate(m.joined_at)}</td>
              {canManage && (
                <td className="right">
                  {myRole === 'owner' && m.role !== 'owner' && (
                    <button className="btn btn-grey btn-small" onClick={() => onRole(m.user_id, m.role === 'admin' ? 'member' : 'admin')}>
                      {m.role === 'admin' ? 'Make member' : 'Make admin'}
                    </button>
                  )}{' '}
                  {m.role !== 'owner' && (myRole === 'owner' || m.role === 'member') && (
                    <button className="btn btn-red btn-small" onClick={() => window.confirm(`Remove ${m.profiles?.username} from ${group.name}?`) && onRemove(m.user_id)}>Remove</button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function GroupFiles({ group, isMember }: { group: Group; isMember: boolean }) {
  const [rows, setRows] = useState<Software[] | null>(null);
  useEffect(() => {
    supabase.from('software').select(SOFTWARE_SELECT).eq('group_id', group.id).order('created_at', { ascending: false })
      .then(({ data }) => setRows((data ?? []) as Software[]));
  }, [group.id]);
  return (
    <>
      {isMember && <p><Link className="btn btn-orange btn-small" to={`/upload?group=${group.id}`}>Upload a file to this group</Link></p>}
      {rows === null ? <Loading /> : rows.length ? <div className="box" style={{ marginBottom: 0 }}>{rows.map((s) => <SoftwareRow key={s.id} sw={s} />)}</div> : <Empty>No files shared in this group yet.</Empty>}
    </>
  );
}

// ---------------------------------------------------------------------------
// Discussions
// ---------------------------------------------------------------------------
function DiscussionList({ group, isMember }: { group: Group; isMember: boolean }) {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<Discussion[] | null>(null);
  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('discussions').select('*, profiles!discussions_author_id_fkey(username, avatar_url)').eq('group_id', group.id)
      .order('is_pinned', { ascending: false }).order('last_reply_at', { ascending: false }).limit(100)
      .then(({ data }) => setRows((data ?? []) as Discussion[]));
  }, [group.id]);

  async function start(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const { data, error: err } = await supabase.from('discussions')
      .insert({ group_id: group.id, author_id: session!.user.id, title: title.trim(), body: body.trim() }).select('id').single();
    if (err) setError(err.message); else navigate(`/groups/${group.slug}/d/${(data as { id: string }).id}`);
  }

  return (
    <>
      {isMember && !writing && <p><button className="btn btn-orange btn-small" onClick={() => setWriting(true)}>Start a Discussion</button></p>}
      {writing && (
        <form onSubmit={start} style={{ marginBottom: 12 }}>
          <ErrorNotice error={error} />
          <div className="form-row"><label>Title</label><input type="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required /></div>
          <div className="form-row"><label>Message</label><textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={10000} required /></div>
          <div className="row"><button className="btn" type="submit">Post</button><button className="btn btn-grey" type="button" onClick={() => setWriting(false)}>Cancel</button></div>
        </form>
      )}
      {!isMember && <p className="small muted">Join this group to start or reply to discussions.</p>}
      {rows === null ? <Loading /> : rows.length ? (
        <table className="table">
          <thead><tr><th>Topic</th><th>Started by</th><th className="right">Replies</th><th>Last post</th></tr></thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id}>
                <td>
                  {d.is_pinned && <span title="Pinned">📌 </span>}{d.is_locked && <span title="Locked">🔒 </span>}
                  <Link to={`/groups/${group.slug}/d/${d.id}`}><b>{d.title}</b></Link>
                </td>
                <td className="small">{d.profiles?.username}</td>
                <td className="right">{d.reply_count}</td>
                <td className="small">{timeAgo(d.last_reply_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <Empty>No discussions yet.</Empty>}
    </>
  );
}

export function DiscussionPage() {
  const { slug, id } = useParams();
  const { session, profile } = useAuth();
  const navigate = useNavigate();
  const [group, setGroup] = useState<Group | null>(null);
  const [d, setD] = useState<Discussion | null | undefined>(undefined);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [myRole, setMyRole] = useState<GroupRole | null>(null);
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isConfigured) { setD(null); return; }
    const [{ data: g }, { data: disc }, { data: r }] = await Promise.all([
      supabase.from('groups').select('*').eq('slug', slug ?? '').maybeSingle(),
      supabase.from('discussions').select('*, profiles!discussions_author_id_fkey(username, avatar_url)').eq('id', id ?? '').maybeSingle(),
      supabase.from('discussion_replies').select('*, profiles!discussion_replies_author_id_fkey(username, avatar_url)').eq('discussion_id', id ?? '').order('created_at'),
    ]);
    setGroup(g as Group | null);
    setD(disc as Discussion | null);
    setReplies((r ?? []) as Reply[]);
    if (g && session) {
      const { data: m } = await supabase.from('group_members').select('role').eq('group_id', (g as Group).id).eq('user_id', session.user.id).maybeSingle();
      setMyRole((m as { role: GroupRole } | null)?.role ?? null);
    }
  }, [slug, id, session]);

  useEffect(() => { load(); }, [load]);

  if (d === undefined) return <Loading />;
  if (!d || !group) return <Box title="Discussion not found">It may have been deleted, or the group is private. <Link to="/groups">Back to groups</Link>.</Box>;

  const canModerate = myRole === 'owner' || myRole === 'admin' || !!profile?.is_admin;

  async function reply(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const { error: err } = await supabase.from('discussion_replies').insert({ discussion_id: d!.id, author_id: session!.user.id, body: body.trim() });
    if (err) setError(err.message); else { setBody(''); load(); }
  }

  async function moderate(pinned: boolean, locked: boolean) {
    const { error: err } = await supabase.rpc('moderate_discussion', { did: d!.id, pinned, locked });
    if (err) setError(err.message); else load();
  }

  async function deleteReply(rid: string) {
    await supabase.from('discussion_replies').delete().eq('id', rid);
    load();
  }

  async function deleteDiscussion() {
    if (!window.confirm('Delete this whole discussion?')) return;
    const { error: err } = await supabase.from('discussions').delete().eq('id', d!.id);
    if (err) setError(err.message); else navigate(`/groups/${group!.slug}`);
  }

  const posts = [{ ...d, discussion_id: d.id } as unknown as Reply, ...replies];

  return (
    <>
      <p className="small"><Link to="/groups">Groups</Link> » <Link to={`/groups/${group.slug}`}>{group.name}</Link> » {d.title}</p>
      <ErrorNotice error={error} />
      <Box
        title={<>{d.is_pinned && '📌 '}{d.is_locked && '🔒 '}{d.title}</>}
        right={(canModerate || d.author_id === session?.user.id) && (
          <span className="row">
            {canModerate && <button className="btn btn-grey btn-small" onClick={() => moderate(!d.is_pinned, d.is_locked)}>{d.is_pinned ? 'Unpin' : 'Pin'}</button>}
            {canModerate && <button className="btn btn-grey btn-small" onClick={() => moderate(d.is_pinned, !d.is_locked)}>{d.is_locked ? 'Unlock' : 'Lock'}</button>}
            <button className="btn btn-red btn-small" onClick={deleteDiscussion}>Delete</button>
          </span>
        )}
        bodyless
      >
        {posts.map((p, i) => (
          <div className="post" key={p.id + i}>
            <Avatar username={p.profiles?.username} url={p.profiles?.avatar_url} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <Link className="post-author" to={`/user/${p.profiles?.username}`}>{p.profiles?.username}</Link>
              <span className="post-time">{timeAgo(p.created_at)}</span>
              {i > 0 && (p.author_id === session?.user.id || canModerate) && (
                <a href="#" className="small" style={{ float: 'right' }} onClick={(e) => { e.preventDefault(); deleteReply(p.id); }}>delete</a>
              )}
              <div className="prewrap">{p.body}</div>
            </div>
          </div>
        ))}
        <div className="box-body" style={{ borderTop: '1px solid #e1e9f2' }}>
          {!session ? <LoginPrompt what="reply" />
            : d.is_locked ? <p className="muted">This discussion is locked.</p>
            : !myRole ? <p className="muted">Join the group to reply.</p>
            : (
              <form onSubmit={reply}>
                <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a reply…" maxLength={10000} />
                <div className="right mt"><button className="btn" type="submit" disabled={!body.trim()}>Post Reply</button></div>
              </form>
            )}
        </div>
      </Box>
    </>
  );
}

// ---------------------------------------------------------------------------
// My invites
// ---------------------------------------------------------------------------
export function Invites() {
  const { session } = useAuth();
  const [rows, setRows] = useState<{ id: string; created_at: string; groups: Pick<Group, 'name' | 'slug'> | null; inviter: { username: string } | null }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!session) return;
    supabase.from('group_invites')
      .select('id, created_at, groups(name, slug), inviter:profiles!group_invites_inviter_id_fkey(username)')
      .eq('invitee_id', session.user.id).eq('status', 'pending').order('created_at', { ascending: false })
      .then(({ data, error: err }) => { if (err) setError(err.message); setRows((data ?? []) as unknown as NonNullable<typeof rows>); });
  }, [session]);

  useEffect(() => { load(); }, [load]);

  if (!session) return <Box title="My Invites"><LoginPrompt what="see your invites" /></Box>;

  async function respond(id: string, accept: boolean) {
    const { error: err } = await supabase.rpc('respond_to_invite', { invite: id, accept });
    if (err) setError(errorMessage(err)); else load();
  }

  return (
    <Box title="My Group Invites" bodyless>
      <ErrorNotice error={error} />
      {rows === null ? <Loading /> : rows.length ? (
        <table className="table">
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><b>{r.inviter?.username}</b> invited you to <Link to={`/groups/${r.groups?.slug}`}><b>{r.groups?.name}</b></Link> <span className="small muted">{timeAgo(r.created_at)}</span></td>
                <td className="right">
                  <button className="btn btn-green btn-small" onClick={() => respond(r.id, true)}>Accept</button>{' '}
                  <button className="btn btn-grey btn-small" onClick={() => respond(r.id, false)}>Decline</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <Empty>No invites right now.</Empty>}
    </Box>
  );
}
