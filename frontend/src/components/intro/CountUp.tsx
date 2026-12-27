import { useEffect, useRef } from 'react';

const COUNT_MS = 900;

/** A number that runs up to its value, once. */
export function CountUp({ value, format = String }: { value: number; format?: (value: number) => string }) {
  const element = useRef<HTMLElement>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const began = performance.now();
    const step = (now: number) => {
      const share = Math.min(1, (now - began) / COUNT_MS);
      const shown = value * (1 - (1 - share) ** 4);
      if (element.current) element.current.textContent = format(share < 1 ? Math.floor(shown) : value);
      if (share < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, format]);

  return <b ref={element}>{format(value)}</b>;
}
