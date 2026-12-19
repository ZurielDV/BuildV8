import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { configProblem, isConfigured, supabase } from '../lib/supabase';
import type { Category, Software } from '../lib/types';
import { Box, SoftwareIcon } from './ui';
import { LogoMark } from './Logo';
import { CategoryIcon } from './CategoryIcon';

function Header() {
  const { profile, session, loading, signOut } = useAuth();
  const username = profile?.username ?? (session?.user.user_metadata?.username as string | undefined) ?? 'member';
  const [q, setQ] = useState('');
  const navigate = useNavigate();

  function onSearch(e: FormEvent) {
    e.preventDefault();
    if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  const tabs = [
    ['/', 'Home'],
    ['/categories', 'Categories'],
    ['/search', 'Search'],
    ['/upload', 'Upload'],
    ['/groups', 'Groups'],
  ];

  return (
    <header className="site-header">
      <div className="wrap">
        <Link to="/" className="logo">
          <LogoMark />
          <span className="logo-words">
            <span className="logo-line">
              <span className="logo-text">Build <b>V8</b></span>
              <span className="beta">Beta</span>
            </span>
            <span className="logo-tagline">Download. Share. Build together.</span>
          </span>
        </Link>
        <div className="header-right">
          {loading ? (
            <>Checking your login…</>
          ) : session ? (
            <>
              Welcome back, <Link to={`/user/${username}`}>{username}</Link>!{' '}
              <Link to="/invites">Invites</Link> · {profile?.is_admin && <><Link to="/admin">Admin</Link> · </>}
              <a href="#" onClick={(e) => { e.preventDefault(); signOut(); }}>Logout</a>
            </>
          ) : (
            <>Welcome, guest! <Link to="/login">Login</Link> or <Link to="/signup">Sign up</Link></>
          )}
          <form className="search-form" onSubmit={onSearch}>
            <input type="text" placeholder="Search software..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search software" />
            <button className="btn btn-orange" type="submit">Search</button>
          </form>
        </div>
      </div>
      <nav className="tabs">
        <div className="wrap">
          {tabs.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>{label}</NavLink>
          ))}
        </div>
      </nav>
    </header>
  );
}

function Sidebar() {
  const [cats, setCats] = useState<(Category & { count: number })[]>([]);
  const [tags, setTags] = useState<[string, number][]>([]);
  const [hot, setHot] = useState<Software[]>([]);
  const [catError, setCatError] = useState<string | null>(null);
  const [allTags, setAllTags] = useState(false);

  useEffect(() => {
    if (!isConfigured) return;
    (async () => {
      const [{ data: c, error: ce }, { data: s }] = await Promise.all([
        supabase.from('categories').select('*').order('sort_order'),
        supabase.from('software').select('category_id, tags').eq('status', 'approved').limit(1000),
      ]);
      const counts = new Map<number, number>();
      const tagCounts = new Map<string, number>();
      for (const row of (s ?? []) as Pick<Software, 'category_id' | 'tags'>[]) {
        counts.set(row.category_id, (counts.get(row.category_id) ?? 0) + 1);
        for (const t of row.tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
      }
      if (ce) setCatError(ce.message);
      setCats(((c ?? []) as Category[]).map((cat) => ({ ...cat, count: counts.get(cat.id) ?? 0 })));
      setTags([...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 150).sort((a, b) => a[0].localeCompare(b[0])));

      const { data: h } = await supabase.from('software').select('id, name, version, icon_url, categories(icon)')
        .eq('status', 'approved').order('updated_at', { ascending: false }).limit(6);
      setHot((h ?? []) as unknown as Software[]);
    })();
  }, []);

  const max = Math.max(1, ...tags.map((t) => t[1]));

  return (
    <aside className="sidebar">
      <Box title="Categories" bodyless>
        <ul className="cat-list">
          {cats.map((c) => (
            <li key={c.id}>
              <span className="emoji"><CategoryIcon slug={c.slug} emoji={c.icon} size={18} /></span>
              <Link to={`/category/${c.slug}`}>{c.name}</Link>
              <span className="count">({c.count})</span>
            </li>
          ))}
          {catError && <li className="small" style={{ color: '#8c1d1d' }}>Couldn't load categories: {catError}</li>}
          {!cats.length && !catError && <li className="muted">No categories yet.</li>}
        </ul>
      </Box>
      <Box title="Tag Cloud" bodyless right={tags.length > 25 && (
        <a href="#" onClick={(e) => { e.preventDefault(); setAllTags(!allTags); }}>{allTags ? 'Show fewer' : `Show all ${tags.length} »`}</a>
      )}>
        <div className={`tag-cloud${allTags ? ' expanded' : ''}`}>
          {tags.map(([t, n]) => (
            <Link key={t} to={`/search?tag=${encodeURIComponent(t)}`} style={{ fontSize: `${10 + Math.round((n / max) * 10)}px` }}>{t}</Link>
          ))}
          {!tags.length && <span className="muted">Tags appear here as software is added.</span>}
        </div>
      </Box>
      <Box title="Recently Updated" bodyless>
        <ul className="ranked">
          {hot.map((s) => (
            <li key={s.id}>
              <SoftwareIcon sw={s} />
              <Link className="grow" to={`/software/${s.id}`}>{s.name} <span className="sw-version">{s.version}</span></Link>
            </li>
          ))}
          {!hot.length && <li className="muted">Nothing yet.</li>}
        </ul>
      </Box>
    </aside>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <nav>
        <Link to="/about">About</Link>|
        <Link to="/rules">Rules</Link>|
        <Link to="/report">Report a File</Link>|
        <Link to="/contact">Contact</Link>|
        <Link to="/privacy">Privacy</Link>
      </nav>
      <div>© 2026 Build V8. All software belongs to its respective authors.</div>
      <div className="valid"><span>XHTML 1.0</span><span>CSS 2.1</span><span>RSS 2.0</span></div>
    </footer>
  );
}

export function SetupNotice() {
  if (isConfigured) return null;
  return (
    <div className="notice warn">
      <b>Supabase isn't connected yet.</b> {configProblem} Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to
      your host's environment variables (see <code>SETUP.md</code>), then rebuild the site.
    </div>
  );
}

export function Layout({ children, sidebar = true }: { children: ReactNode; sidebar?: boolean }) {
  const { loading, session, profileError } = useAuth();
  return (
    <>
      <Header />
      <div className="wrap page">
        <main className="main">
          <SetupNotice />
          {session && profileError && (
            <div className="notice warn">You're logged in, but your profile didn't load: {profileError}</div>
          )}
          {/* Wait until we know who's logged in, so pages don't wrongly say "please log in". */}
          {loading ? <Box title="Loading">Just a moment…</Box> : children}
        </main>
        {sidebar && <Sidebar />}
      </div>
      <Footer />
    </>
  );
}
