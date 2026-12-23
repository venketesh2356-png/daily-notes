import { useEffect, useRef } from 'react';

// The window opened last is on top, and Esc closes only that one.
const openWindows: Array<() => void> = [];

function onKeyDown(e: KeyboardEvent) {
  // Already used, for example to close the "/" menu, or by a language keyboard.
  if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
  const close = openWindows.at(-1);
  if (!close) return;
  e.preventDefault();
  close();
}

/** Close a window with the Esc key while it is open. */
export function useEscape(onClose: () => void, open = true) {
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const close = () => latest.current();
    if (openWindows.length === 0) window.addEventListener('keydown', onKeyDown);
    openWindows.push(close);
    return () => {
      openWindows.splice(openWindows.indexOf(close), 1);
      if (openWindows.length === 0) window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);
}
