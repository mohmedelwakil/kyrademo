/**
 * Kyra motion tokens: one curve and one spring, so everything in the app moves
 * alike. The CSS side lives in index.css (--ease-out, --dur-*); keep them in step.
 */

/** Strong ease-out: quick start, long soft landing. Entrances, fades, drops. */
export const EASE_OUT = [0.23, 1, 0.32, 1];

/** Critically damped spring (no overshoot) for layout shifts, panels and indicators. */
export const SPRING = { type: 'spring', duration: 0.35, bounce: 0 };

/** Small entrances: views, popovers, list items. */
export const ENTER = { duration: 0.22, ease: EASE_OUT };
