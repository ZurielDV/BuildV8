import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, Empty, Loading, SOFTWARE_SELECT, SoftwareIcon, SoftwareRow, Stars } from '../components/ui';
import { isConfigured, supabase } from '../lib/supabase';
import type { Software } from '../lib/types';
import { formatNumber } from '../lib/util';

export default function Home() {
  const [newest, setNewest] = useState<Software[] | null>(null);
  const [popular, setPopular] = useState<Software[]>([]);
  const [topRated, setTopRated] = useState<Software[]>([]);
  const [pick, setPick] = useState<Software | null>(null);
  const [stats, setStats] = useState({ programs: 0, downloads: 0 });

  useEffect(() => {
    if (!isConfigured) { setNewest([]); return; }
    (async () => {
      const approved = () => supabase.from('software').select(SOFTWARE_SELECT).eq('status', 'approved');
      const [n, p, t, e, all] = await Promise.all([
        approved().order('created_at', { ascending: false }).limit(8),
        approved().order('download_count', { ascending: false }).limit(5),
        approved().gte('rating_count', 1).order('rating_avg', { ascending: false }).order('rating_count', { ascending: false }).limit(5),
        approved().eq('is_editors_pick', true).order('updated_at', { ascending: false }).limit(1),
        supabase.from('software').select('download_count').eq('status', 'approved').limit(5000),
      ]);
      setNewest((n.data ?? []) as Software[]);
      setPopular((p.data ?? []) as Software[]);
      setTopRated((t.data ?? []) as Software[]);
      setPick(((e.data ?? [])[0] as Software) ?? null);
      const rows = (all.data ?? []) as { download_count: number }[];
      setStats({ programs: rows.length, downloads: rows.reduce((a, r) => a + Number(r.download_count), 0) });
    })();
  }, []);

  return (
    <>
      <div className="box">
        <div className="hero">
          <div className="hero-text">
            <h1>Find it. Download it. Rate it.</h1>
            <p>
              Build V8 is a community software library.{' '}
              {stats.programs > 0
                ? <>Browse {formatNumber(stats.programs)} programs with {formatNumber(stats.downloads)} downloads so far, </>
                : <>We're just getting started, so </>}
              read what other people think, join a group, and share your own creations. Every file is a direct
              download: no download managers, no waiting rooms.
            </p>
            <div className="row">
              <Link className="btn" to="/categories">Browse Categories</Link>
              <Link className="btn btn-orange" to="/upload">Upload Software</Link>
              <Link className="btn btn-grey" to="/signup">Join Free</Link>
            </div>
          </div>
          <div className="editors-pick">
            <div className="label">Editor's Pick</div>
            {pick ? (
              <>
                <div className="row pick-icon" style={{ justifyContent: 'center' }}>
                  <span className="starburst" aria-hidden="true" />
                  <SoftwareIcon sw={pick} big />
                </div>
                <div className="mt"><Link className="sw-name" to={`/software/${pick.id}`}>{pick.name}</Link></div>
                <Stars value={pick.rating_avg} count={pick.rating_count} />
              </>
            ) : (
              <p className="muted small">Our first Editor's Pick is coming soon.</p>
            )}
          </div>
        </div>
      </div>

      <Box title="Newest Software" right={<Link to="/search?sort=new">See all new »</Link>} bodyless>
        {newest === null ? <Loading /> : newest.length ? newest.map((s) => <SoftwareRow key={s.id} sw={s} />) : (
          <Empty>No software yet. <Link to="/upload">Be the first to upload something!</Link></Empty>
        )}
      </Box>

      <div className="two-col">
        <Box title="Most Downloaded" right={<Link to="/search?sort=downloads">More »</Link>} bodyless>
          <ol className="ranked">
            {popular.map((s, i) => (
              <li key={s.id}>
                <span className="num">{i + 1}</span>
                <Link className="grow" to={`/software/${s.id}`}>{s.name}</Link>
                <span className="small muted">{formatNumber(s.download_count)}</span>
              </li>
            ))}
            {!popular.length && <li className="muted">Nothing here yet.</li>}
          </ol>
        </Box>
        <Box title="Top Rated" right={<Link to="/search?sort=rating">More »</Link>} bodyless>
          <ol className="ranked">
            {topRated.map((s, i) => (
              <li key={s.id}>
                <span className="num">{i + 1}</span>
                <Link className="grow" to={`/software/${s.id}`}>{s.name}</Link>
                <Stars value={s.rating_avg} count={s.rating_count} />
              </li>
            ))}
            {!topRated.length && <li className="muted">No ratings yet.</li>}
          </ol>
        </Box>
      </div>
    </>
  );
}
