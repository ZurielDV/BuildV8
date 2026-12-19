import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CategoryIcon } from '../components/CategoryIcon';
import { SuggestCategory } from '../components/CategorySuggestions';
import { Box, Empty, Loading, SOFTWARE_SELECT, SoftwareRow } from '../components/ui';
import { isConfigured, supabase } from '../lib/supabase';
import type { Category, Software } from '../lib/types';

const PAGE_SIZE = 20;

export function Categories() {
  const [cats, setCats] = useState<Category[] | null>(null);
  useEffect(() => {
    if (!isConfigured) { setCats([]); return; }
    supabase.from('categories').select('*').order('sort_order').then(({ data }) => setCats((data ?? []) as Category[]));
  }, []);
  return (
    <>
    <Box title="All Categories" bodyless>
      {cats === null ? <Loading /> : (
        <div className="cat-grid">
          {cats.map((c) => (
            <Link key={c.id} className="cat-card" to={`/category/${c.slug}`}>
              <CategoryIcon slug={c.slug} emoji={c.icon} size={40} />
              <span>{c.name}</span>
            </Link>
          ))}
        </div>
      )}
    </Box>
    <SuggestCategory />
    </>
  );
}

type Sort = 'new' | 'downloads' | 'rating' | 'name';

function SoftwareList({ title, categoryId, query, tag, sort, page, onPage, onSort }: {
  title: ReactNode; categoryId?: number; query?: string; tag?: string; sort: Sort; page: number;
  onPage: (p: number) => void; onSort: (s: Sort) => void;
}) {
  const [rows, setRows] = useState<Software[] | null>(null);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    if (!isConfigured) { setRows([]); return; }
    setRows(null);
    let q = supabase.from('software').select(SOFTWARE_SELECT, { count: 'exact' }).eq('status', 'approved');
    if (categoryId) q = q.eq('category_id', categoryId);
    if (tag) q = q.contains('tags', [tag]);
    if (query) {
      const safe = query.replace(/[%_,()*]/g, ' ').trim();
      if (safe) q = q.or(`name.ilike.%${safe}%,summary.ilike.%${safe}%`);
    }
    if (sort === 'new') q = q.order('created_at', { ascending: false });
    if (sort === 'downloads') q = q.order('download_count', { ascending: false });
    if (sort === 'rating') q = q.order('rating_avg', { ascending: false }).order('rating_count', { ascending: false });
    if (sort === 'name') q = q.order('name');
    q.range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1).then(({ data, count }) => {
      setRows((data ?? []) as Software[]);
      setTotal(count ?? 0);
    });
  }, [categoryId, query, tag, sort, page]);

  const pages = Math.ceil(total / PAGE_SIZE);
  return (
    <Box
      title={title}
      right={
        <select value={sort} onChange={(e) => onSort(e.target.value as Sort)} style={{ width: 'auto', fontSize: 11, padding: 1 }} aria-label="Sort by">
          <option value="new">Newest first</option>
          <option value="downloads">Most downloaded</option>
          <option value="rating">Top rated</option>
          <option value="name">A to Z</option>
        </select>
      }
      bodyless
    >
      {rows === null ? <Loading /> : rows.length ? rows.map((s) => <SoftwareRow key={s.id} sw={s} />) : <Empty>No software found.</Empty>}
      {pages > 1 && (
        <div className="pager">
          <button className="btn btn-grey btn-small" disabled={page === 0} onClick={() => onPage(page - 1)}>« Prev</button>
          <span className="small">Page {page + 1} of {pages}</span>
          <button className="btn btn-grey btn-small" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>Next »</button>
        </div>
      )}
    </Box>
  );
}

export function CategoryPage() {
  const { slug } = useParams();
  const [cat, setCat] = useState<Category | null | undefined>(undefined);
  const [sort, setSort] = useState<Sort>('new');
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
    if (!isConfigured) { setCat(null); return; }
    supabase.from('categories').select('*').eq('slug', slug ?? '').maybeSingle().then(({ data }) => setCat(data as Category | null));
  }, [slug]);

  if (cat === undefined) return <Loading />;
  if (cat === null) return <Box title="Category not found">That category doesn't exist. <Link to="/categories">See all categories</Link>.</Box>;
  return (
    <SoftwareList title={<span className="title-with-icon"><CategoryIcon slug={cat.slug} emoji={cat.icon} size={20} />{cat.name}</span>} categoryId={cat.id} sort={sort} page={page}
      onPage={setPage} onSort={(s) => { setSort(s); setPage(0); }} />
  );
}

export function Search() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const tag = params.get('tag') ?? '';
  const sort = (params.get('sort') as Sort) || 'new';
  const page = Number(params.get('page') ?? 0);
  const [input, setInput] = useState(q);

  useEffect(() => { setInput(q); }, [q]);

  function update(next: Record<string, string>) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) v ? p.set(k, v) : p.delete(k);
    setParams(p);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    update({ q: input.trim(), tag: '', page: '' });
  }

  const title = tag ? `Tagged "${tag}"` : q ? `Results for "${q}"` : 'All Software';
  return (
    <>
      <Box title="Search">
        <form className="row" onSubmit={onSubmit}>
          <input type="text" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Program name or keyword" style={{ flex: 1 }} />
          <button className="btn btn-orange" type="submit">Search</button>
        </form>
      </Box>
      <SoftwareList title={title} query={q} tag={tag} sort={sort} page={page}
        onPage={(n) => update({ page: String(n) })} onSort={(s) => update({ sort: s, page: '' })} />
    </>
  );
}
