import { useLayoutEffect, useRef, useState } from 'react';

/** Rendering width when the element can't be measured yet (tests, hidden tabs). */
export const FALLBACK_WIDTH = 320;

/** Tracks an element's content width so charts can draw at 1:1 pixels. */
export function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = (next: number) => setWidth((prev) => (Math.abs(prev - next) >= 1 ? Math.round(next) : prev));
    update(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) update(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, width: width > 0 ? width : FALLBACK_WIDTH };
}
