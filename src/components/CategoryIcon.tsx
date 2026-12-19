/* Glossy 2008-style icons for the built-in categories.
   Unknown categories (added later in the database) fall back to their emoji. */
import { ReactNode, useId } from 'react';

type Look = { top: string; bottom: string; edge: string; glyph: ReactNode };

const W = { fill: 'none', stroke: '#fff', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const LOOKS: Record<string, Look> = {
  internet: {
    top: '#7cc4ff', bottom: '#1668c4', edge: '#0a3d7d',
    glyph: <g {...W}><circle cx="16" cy="16" r="8" /><ellipse cx="16" cy="16" rx="3.6" ry="8" /><path d="M8.5 13h15M8.5 19h15" /></g>,
  },
  multimedia: {
    top: '#d7a6ff', bottom: '#7a2fc4', edge: '#4c1784',
    glyph: <g fill="#fff"><path d="M13 8.5l10-2.5v13" {...W} /><path d="M13 8.5v13" {...W} /><ellipse cx="10.5" cy="21.5" rx="3.3" ry="2.6" /><ellipse cx="20.5" cy="19.5" rx="3.3" ry="2.6" /></g>,
  },
  security: {
    top: '#a6ef6c', bottom: '#3f9a06', edge: '#2d6b07',
    glyph: <g><path d="M16 6.5l8 3v6c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10v-6z" fill="#fff" /><path d="M12.2 16l2.7 2.7 5-5.2" {...W} stroke="#3f9a06" /></g>,
  },
  utilities: {
    top: '#ffd27a', bottom: '#e07800', edge: '#9a4f00',
    glyph: <g><path d="M21.6 6.8a5 5 0 0 0-5.8 6.6l-8.3 8.3a1.9 1.9 0 0 0 2.7 2.7l8.3-8.3a5 5 0 0 0 6.6-5.8l-3 3-2.9-.6-.6-2.9z" fill="#fff" /></g>,
  },
  office: {
    top: '#8fe3f0', bottom: '#1795b0', edge: '#0b5f73',
    glyph: <g><path d="M10 6.5h8.5l4.5 4.5v14.5H10z" fill="#fff" /><path d="M18.5 6.5V11H23" fill="#cdeef5" /><path d="M13 15h7M13 18h7M13 21h5" stroke="#1795b0" strokeWidth="1.5" strokeLinecap="round" /></g>,
  },
  'developer-tools': {
    top: '#8a9bb0', bottom: '#2f3d4f', edge: '#1a2330',
    glyph: <g {...W} stroke="#8dff6a"><path d="M12 11l-5 5 5 5M20 11l5 5-5 5" /><path d="M17.5 9l-3 14" stroke="#fff" /></g>,
  },
  graphics: {
    top: '#ffa6d2', bottom: '#d6247a', edge: '#8c1250',
    glyph: <g><path d="M16 7a9 9 0 1 0 0 18c1.6 0 2-1.2 1.4-2.3-.8-1.3 0-2.7 1.5-2.7H21a4 4 0 0 0 4-4c0-5-4-9-9-9z" fill="#fff" /><circle cx="11.5" cy="14" r="1.6" fill="#e83b3b" /><circle cx="15" cy="10.6" r="1.6" fill="#f2b705" /><circle cx="19.6" cy="11.6" r="1.6" fill="#3aa63a" /><circle cx="12" cy="19" r="1.6" fill="#2a7ed3" /></g>,
  },
  games: {
    top: '#ff9a8a', bottom: '#d32f22', edge: '#8a170f',
    glyph: <g><path d="M10 11h12a4.5 4.5 0 0 1 4.4 5.4l-.9 4.6a2.4 2.4 0 0 1-4.1 1.1L19 19.5h-6l-2.4 2.6a2.4 2.4 0 0 1-4.1-1.1l-.9-4.6A4.5 4.5 0 0 1 10 11z" fill="#fff" /><path d="M11 13.6v4M9 15.6h4" stroke="#d32f22" strokeWidth="1.6" strokeLinecap="round" /><circle cx="20.4" cy="14.4" r="1.1" fill="#d32f22" /><circle cx="22.4" cy="16.6" r="1.1" fill="#d32f22" /></g>,
  },
  system: {
    top: '#d3dbe4', bottom: '#6b7b8c', edge: '#3c4957',
    glyph: <g><path fill="#fff" d="M14.6 6.5h2.8l.5 2.6 1.9.8 2.2-1.5 2 2-1.5 2.2.8 1.9 2.6.5v2.8l-2.6.5-.8 1.9 1.5 2.2-2 2-2.2-1.5-1.9.8-.5 2.6h-2.8l-.5-2.6-1.9-.8-2.2 1.5-2-2 1.5-2.2-.8-1.9-2.6-.5v-2.8l2.6-.5.8-1.9-1.5-2.2 2-2 2.2 1.5 1.9-.8z" /><circle cx="16" cy="16" r="3.2" fill="#6b7b8c" /></g>,
  },
  mobile: {
    top: '#c4f58c', bottom: '#5aa80f', edge: '#36700a',
    glyph: <g><rect x="11" y="6" width="10" height="20" rx="2.2" fill="#fff" /><rect x="12.6" y="9" width="6.8" height="12.5" rx=".6" fill="#5aa80f" /><circle cx="16" cy="23.6" r="1" fill="#5aa80f" /></g>,
  },
  retro: {
    top: '#ffb77a', bottom: '#b85a12', edge: '#6e3307',
    glyph: <g><path d="M8 8h13.5L24 10.5V24H8z" fill="#fff" /><rect x="11" y="8" width="9" height="5.5" fill="#b85a12" /><rect x="17" y="9" width="2" height="3.5" fill="#fff" /><rect x="10.5" y="16.5" width="11" height="7.5" rx=".5" fill="#ffd8b5" /></g>,
  },
};

export function CategoryIcon({ slug, emoji, size = 20 }: { slug: string; emoji?: string; size?: number }) {
  const id = useId().replace(/:/g, '');
  const look = LOOKS[slug];
  if (!look) return <span className="cat-emoji" style={{ fontSize: size * 0.8, width: size, display: 'inline-block', textAlign: 'center' }}>{emoji}</span>;
  return (
    <svg className="cat-icon" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id={`b${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={look.top} />
          <stop offset="1" stopColor={look.bottom} />
        </linearGradient>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".7" />
          <stop offset="1" stopColor="#fff" stopOpacity=".05" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="7" fill={`url(#b${id})`} stroke={look.edge} strokeWidth="1" />
      <g style={{ filter: 'drop-shadow(0 1px 0 rgba(0,0,0,.35))' }}>{look.glyph}</g>
      <path d="M1.5 8a6.5 6.5 0 0 1 6.5-6.5h16A6.5 6.5 0 0 1 30.5 8v4c-8 3.5-21 3.5-29 0z" fill={`url(#g${id})`} />
    </svg>
  );
}
