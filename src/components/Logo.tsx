/* Build V8 logo mark: a glossy 2008-style app badge with a download arrow.
   Drawn inline so the shine can sweep across it with CSS. */
export function LogoMark({ size = 48 }: { size?: number }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="lm-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7cc4ff" />
          <stop offset=".48" stopColor="#2a86e0" />
          <stop offset=".5" stopColor="#1668c4" />
          <stop offset="1" stopColor="#0d4a94" />
        </linearGradient>
        <linearGradient id="lm-gloss" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".75" />
          <stop offset="1" stopColor="#fff" stopOpacity=".08" />
        </linearGradient>
        <linearGradient id="lm-arrow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c4f58c" />
          <stop offset=".5" stopColor="#6fd02a" />
          <stop offset=".52" stopColor="#4fb30c" />
          <stop offset="1" stopColor="#3f9a06" />
        </linearGradient>
        <linearGradient id="lm-shine" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".9" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id="lm-clip">
          <rect x="4" y="4" width="56" height="56" rx="13" />
        </clipPath>
      </defs>
      <rect x="4" y="6" width="56" height="56" rx="13" fill="#062a57" opacity=".35" />
      <rect x="4" y="4" width="56" height="56" rx="13" fill="url(#lm-body)" stroke="#0a3d7d" strokeWidth="1.5" />
      <g clipPath="url(#lm-clip)">
        <text x="29" y="38" textAnchor="middle" fontFamily="'Trebuchet MS', Arial, sans-serif" fontWeight="bold" fontSize="25" fill="#0a3d7d" opacity=".5">V8</text>
        <text x="29" y="36.5" textAnchor="middle" fontFamily="'Trebuchet MS', Arial, sans-serif" fontWeight="bold" fontSize="25" fill="#fff" letterSpacing="-1">V8</text>
        <path d="M4 4h56v22c-14 6-38 6-56 0z" fill="url(#lm-gloss)" />
        <rect className="logo-shine" x="-40" y="0" width="26" height="64" fill="url(#lm-shine)" transform="skewX(-20)" />
      </g>
      <g className="logo-arrow">
        <circle cx="50" cy="50" r="11.5" fill="url(#lm-arrow)" stroke="#2d6b07" strokeWidth="1.5" />
        <path d="M46.5 43h7v6h4l-7.5 8-7.5-8h4z" fill="#fff" stroke="#2d6b07" strokeWidth=".8" strokeLinejoin="round" />
        <ellipse cx="50" cy="44.5" rx="8" ry="4" fill="#fff" opacity=".35" />
      </g>
    </svg>
  );
}
