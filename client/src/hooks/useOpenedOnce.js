import { useState } from 'react';

/**
 * True from the first time `open` is true onward. Lets a lazily loaded modal be
 * downloaded on first open and then stay mounted, so closing it keeps its state
 * (an unapproved AI breakdown, a half-written task) exactly as before.
 */
export function useOpenedOnce(open) {
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  return opened;
}
