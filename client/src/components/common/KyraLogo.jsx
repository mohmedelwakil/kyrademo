import React, { useId } from 'react';

/**
 * The Kyra mark: a "K" drawn as a branch graph — the trunk is main, the two
 * arms fork from one commit like feature branches, each ending in a commit node —
 * on an icy glass tile with a specular highlight. Same art as public/kyra-icon.svg.
 */
export function KyraMark({ size = 28, className = '' }) {
  // Unique gradient ids: the mark can appear several times on one page.
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-tile`} x1="6" y1="1" x2="34" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#6FB9F4" />
          <stop offset="0.5" stopColor="#2E78D2" />
          <stop offset="1" stopColor="#173F7A" />
        </linearGradient>
        <linearGradient id={`${id}-sheen`} x1="20" y1="1" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.32" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="39" height="39" rx="11" fill={`url(#${id}-tile)`} />
      <path d="M1 12A11 11 0 0 1 12 1h16a11 11 0 0 1 11 11v5c-9 3.2-29 3.2-38 0Z" fill={`url(#${id}-sheen)`} />
      <rect x="0.5" y="0.5" width="39" height="39" rx="11" stroke="#FFFFFF" strokeOpacity="0.35" />
      <g stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round">
        <path d="M14 9.5v21" />
        <path d="M14 21c0-5.6 5-8.6 12-9.5" />
        <path d="M14 21c0 5.6 5 8.6 12 9.5" />
      </g>
      <circle cx="26" cy="11.5" r="2.7" fill="#FFFFFF" />
      <circle cx="26" cy="30.5" r="2.7" fill="#FFFFFF" />
      <circle cx="14" cy="21" r="3.6" fill="#FFFFFF" />
      <circle cx="14" cy="21" r="1.5" fill="#1C4C8E" />
    </svg>
  );
}

/** Wordmark: "kyra" in the display face, "AI" lighter so the name leads. */
export function KyraWordmark({ className = '' }) {
  return (
    <span className={`font-display font-bold tracking-tight text-slate-900 dark:text-zinc-100 ${className}`}>
      kyra<span className="font-semibold text-slate-600 dark:text-zinc-400">AI</span>
    </span>
  );
}
