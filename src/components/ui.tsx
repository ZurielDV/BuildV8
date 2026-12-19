import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { imageUrl } from '../lib/supabase';
import type { Software } from '../lib/types';
import { formatBytes, formatDate, formatNumber } from '../lib/util';

export function Box({ title, right, children, bodyless }: {
  title?: ReactNode; right?: ReactNode; children: ReactNode; bodyless?: boolean;
}) {
  return (
    <div className="box">
      {title && <div className="box-title"><span>{title}</span>{right}</div>}
      {bodyless ? children : <div className="box-body">{children}</div>}
    </div>
  );
}

export function Stars({ value, count }: { value: number; count?: number }) {
  const full = Math.round(value);
  return (
    <span className="stars" title={count !== undefined ? `${Number(value).toFixed(1)} from ${count} rating${count === 1 ? '' : 's'}` : undefined}>
      {[1, 2, 3, 4, 5].map((i) => <span key={i} className={i <= full ? '' : 'off'}>★</span>)}
    </span>
  );
}

export function SoftwareIcon({ sw, big }: { sw: Pick<Software, 'icon_url' | 'name'> & { categories?: { icon: string } | null }; big?: boolean }) {
  const src = imageUrl(sw.icon_url);
  return (
    <div className={`sw-icon${big ? ' big' : ''}`}>
      {src ? <img src={src} alt="" /> : <span>{sw.categories?.icon ?? '📦'}</span>}
    </div>
  );
}

export function SoftwareRow({ sw }: { sw: Software }) {
  return (
    <div className="sw-row">
      <SoftwareIcon sw={sw} />
      <div className="sw-info">
        <Link className="sw-name" to={`/software/${sw.id}`}>{sw.name}</Link>
        <span className="sw-version">{sw.version}</span>
        {sw.status !== 'approved' && <> <span className={`badge ${sw.status}`}>{sw.status}</span></>}
        <div>{sw.summary}</div>
        <div className="sw-meta">
          {sw.categories && <Link to={`/category/${sw.categories.slug}`}>{sw.categories.name}</Link>}
          {' · '}{sw.licence} · {formatBytes(sw.file_size)} · Added {formatDate(sw.created_at)}
        </div>
      </div>
      <div className="sw-side">
        <Stars value={sw.rating_avg} count={sw.rating_count} />
        <span>{formatNumber(sw.download_count)} downloads</span>
        <Link className="btn btn-small" to={`/software/${sw.id}`}>Download</Link>
      </div>
    </div>
  );
}

const AVATAR_COLOURS = ['#3d8fde', '#e8730c', '#4caf0b', '#8e44ad', '#c0392b', '#16a085', '#d35400', '#2c3e50'];

export function Avatar({ username, url, big }: { username?: string | null; url?: string | null; big?: boolean }) {
  const src = imageUrl(url);
  if (src) return <img className={`avatar${big ? ' big' : ''}`} src={src} alt="" />;
  const name = username ?? '?';
  const colour = AVATAR_COLOURS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLOURS.length];
  return (
    <div className={`avatar${big ? ' big' : ''}`} style={{ background: `linear-gradient(to bottom, ${colour}cc, ${colour})` }}>
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

export function Loading() {
  return (
    <div className="empty loading">
      <span className="spinner" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</span>
      Loading…
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function ErrorNotice({ error }: { error: string | null }) {
  if (!error) return null;
  return <div className="notice error">{error}</div>;
}

export function LoginPrompt({ what }: { what: string }) {
  return (
    <div className="notice info">
      Please <Link to="/login">log in</Link> or <Link to="/signup">sign up</Link> to {what}.
    </div>
  );
}

export const SOFTWARE_SELECT = '*, categories(slug, name, icon), profiles!software_uploader_id_fkey(username)';
