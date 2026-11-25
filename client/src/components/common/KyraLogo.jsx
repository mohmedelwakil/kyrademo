import React, { useId } from 'react';

/**
 * The Kyra mark: a "K" whose stem is the main branch (a pill with three commit
 * dots) and whose arms fork from one central commit. Colours come from theme
 * tokens (--logo-*, index.css): the stem is cream on True Dark and inverts to deep
 * navy on the light themes; the arms deepen on light themes to keep contrast.
 * Same art as public/kyra-icon.svg.
 */
export function KyraMark({ size = 28, className = '' }) {
  // Unique ids: the mark can appear several times on one page.
  const id = useId().replace(/:/g, '');
  const stop = (offset, token, fallback) => <stop offset={offset} style={{ stopColor: `var(${token}, ${fallback})` }} />;
  return (
    <svg width={size} height={size} viewBox="92 92 328 328" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-arm`} x1="185" y1="256" x2="375" y2="256" gradientUnits="userSpaceOnUse">
          {stop('0%', '--logo-arm-a', '#7CCBF7')}
          {stop('40%', '--logo-arm-b', '#3A93E0')}
          {stop('100%', '--logo-arm-c', '#1D5FB0')}
        </linearGradient>
        {/* Cut-outs: the line and commit rings in the stem, and the gaps that separate the arms. */}
        <mask id={`${id}-cut`}>
          <rect width="512" height="512" fill="white" />
          <line x1="168" y1="132" x2="168" y2="380" stroke="black" strokeWidth="9" strokeLinecap="round" />
          {[154, 256, 348].map((cy) => (
            <g key={cy}>
              <circle cx="168" cy={cy} r="15" fill="black" />
              <circle cx="168" cy={cy} r="7.5" fill="white" />
            </g>
          ))}
          <path d="M 201 182 C 180 198, 173 218, 173 242" stroke="black" strokeWidth="8" strokeLinecap="round" />
          <path d="M 173 342 C 182 295, 206 268, 232 258" stroke="black" strokeWidth="9" strokeLinecap="round" />
          <circle cx="256" cy="256" r="37" fill="black" />
          <circle cx="256" cy="256" r="32" fill="white" />
          <circle cx="256" cy="256" r="13" fill="black" />
        </mask>
      </defs>
      <g mask={`url(#${id}-cut)`}>
        <rect x="135" y="96" width="66" height="320" rx="33" style={{ fill: 'var(--logo-stem, #0F2A4A)' }} />
        <path d="M 276 278 L 336 336 C 362 362, 344 406, 308 396 C 296 392, 286 384, 276 374 L 224 322" stroke={`url(#${id}-arm)`} strokeWidth="32" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M 196 306 C 196 268, 198 242, 204 222 C 210 202, 224 194, 242 180 L 292 132 C 320 104, 366 130, 354 168 C 350 180, 341 190, 331 200 L 276 254" stroke={`url(#${id}-arm)`} strokeWidth="32" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="256" cy="256" r="33" fill={`url(#${id}-arm)`} />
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
