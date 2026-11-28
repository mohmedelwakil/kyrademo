import React, { useId } from 'react';

/**
 * The Kyra mark: custom branch-"K" emblem from assets/logo.svg.
 * Uses unique gradient/mask IDs per instance and a fitted viewBox so it
 * scales crisply at any size across mobile, tablet, and desktop screens.
 */
export function KyraMark({ size = 28, className = '' }) {
  // Unique gradient/mask ids: the mark can appear several times on one page.
  const id = useId().replace(/:/g, '');
  const gradId = `${id}-kyraIceBlue`;
  const maskId = `${id}-kyraMask`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="86 66 340 380"
      preserveAspectRatio="xMidYMid meet"
      fill="none"
      className={`shrink-0 block ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="185" y1="256" x2="375" y2="256" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D4F2FF" />
          <stop offset="40%" stopColor="#86D8FD" />
          <stop offset="100%" stopColor="#5EC4F8" />
        </linearGradient>

        <mask id={maskId}>
          <rect width="512" height="512" fill="white" />
          <line x1="168" y1="132" x2="168" y2="380" stroke="black" strokeWidth="9" strokeLinecap="round" />
          <circle cx="168" cy="154" r="15" fill="black" />
          <circle cx="168" cy="256" r="15" fill="black" />
          <circle cx="168" cy="348" r="15" fill="black" />
          <circle cx="168" cy="154" r="7.5" fill="white" />
          <circle cx="168" cy="256" r="7.5" fill="white" />
          <circle cx="168" cy="348" r="7.5" fill="white" />
          <path d="M 201 182 C 180 198, 173 218, 173 242" stroke="black" strokeWidth="8" strokeLinecap="round" fill="none" />
          <path d="M 173 342 C 182 295, 206 268, 232 258" stroke="black" strokeWidth="9" strokeLinecap="round" fill="none" />
          <circle cx="256" cy="256" r="37" fill="black" />
          <circle cx="256" cy="256" r="32" fill="white" />
          <circle cx="256" cy="256" r="13" fill="black" />
        </mask>
      </defs>

      <g mask={`url(#${maskId})`}>
        <rect x="135" y="96" width="66" height="320" rx="33" className="fill-slate-900 dark:fill-[#F5F3EA] transition-colors duration-200" />
        <path
          d="M 276 278 L 336 336 C 362 362, 344 406, 308 396 C 296 392, 286 384, 276 374 L 224 322"
          stroke={`url(#${gradId})`}
          strokeWidth="32"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d="M 196 306 C 196 268, 198 242, 204 222 C 210 202, 224 194, 242 180 L 292 132 C 320 104, 366 130, 354 168 C 350 180, 341 190, 331 200 L 276 254"
          stroke={`url(#${gradId})`}
          strokeWidth="32"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <circle cx="256" cy="256" r="33" fill={`url(#${gradId})`} />
      </g>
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
