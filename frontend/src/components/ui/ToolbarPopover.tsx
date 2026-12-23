import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const GAP = 8;

/**
 * A popup under the button it is placed next to. It is drawn on the page itself,
 * because a toolbar that scrolls sideways would cut it off.
 */
export default function ToolbarPopover({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const markerRef = useRef<HTMLSpanElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ top: 0, left: 0 });

  useLayoutEffect(() => {
    const update = () => {
      const button = markerRef.current?.parentElement?.getBoundingClientRect();
      const width = popupRef.current?.offsetWidth;
      if (!button || !width) return;
      // Line up with the button's right edge, but stay on the screen.
      const left = Math.min(button.right, window.innerWidth - GAP) - width;
      setPlace({ top: button.bottom + GAP, left: Math.max(GAP, left) });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, []);

  return (
    <>
      <span ref={markerRef} hidden />
      {createPortal(
        <div
          ref={popupRef}
          className={`fixed z-40 overflow-y-auto ${className}`}
          style={{
            top: place.top,
            left: place.left,
            maxHeight: `calc(100dvh - ${place.top + GAP}px)`,
            maxWidth: `calc(100vw - ${2 * GAP}px)`,
          }}
        >
          {children}
        </div>,
        document.body
      )}
    </>
  );
}
