import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/**
 * Gives a modal an exit animation without restructuring it.
 *
 * A modal renders `<ModalPresence open={false} />` where it used to return null,
 * and wraps its markup in `<ModalPresence open>`. Both branches share this root,
 * so on close AnimatePresence keeps the last rendered markup and fades it out.
 * The wrapper sits above the app and lets clicks through to anything it doesn't cover.
 */
export default function ModalPresence({ open, children }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none fixed inset-0 z-[10000] [&>*]:pointer-events-auto"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
