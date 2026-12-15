import { useEffect, useMemo, useRef, useState } from 'react';

function prefersMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function' || typeof window.requestAnimationFrame !== 'function') return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * A number that counts up to its value, rendered as one text node (number + suffix) so copied
 * text and screen readers get plain text. Without motion it simply shows the value.
 */
export function AnimatedNumber({ value, duration = 900, decimals = 0, suffix = '' }) {
  const target = Number(value);
  const valid = value !== null && value !== undefined && value !== '' && Number.isFinite(target);
  const [shown, setShown] = useState(() => (valid && prefersMotion() ? 0 : target));
  const fromRef = useRef(Number.isFinite(shown) ? shown : 0);

  useEffect(() => {
    if (!valid) return undefined;
    if (!prefersMotion()) {
      setShown(target);
      return undefined;
    }
    const from = fromRef.current;
    const start = performance.now();
    let frame;
    const tick = (now) => {
      const p = Math.max(0, Math.min(1, (now - start) / duration));
      const next = from + (target - from) * (1 - (1 - p) ** 3);
      setShown(next);
      fromRef.current = next;
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, valid, duration]);

  if (!valid) return <>{value ?? '—'}</>;
  return <span className="ath-count">{`${Number(shown).toFixed(decimals)}${suffix}`}</span>;
}

const COLORS = ['#2de3eb', '#ffd15b', '#3ddc97', '#8ff4ff', '#ffffff', '#ff9d8f'];

/** A short confetti burst. Purely decorative and hidden from assistive technology. */
export function Celebration({ pieces = 42 }) {
  const items = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => {
        const angle = (i / pieces) * Math.PI * 2 + (i % 3) * 0.21;
        const distance = 180 + ((i * 53) % 220);
        return {
          '--x': `${Math.round(Math.cos(angle) * distance)}px`,
          '--y': `${Math.round(Math.sin(angle) * distance * 0.8 + 160)}px`,
          '--r': `${(i % 2 ? 1 : -1) * (240 + ((i * 37) % 300))}deg`,
          '--d': `${(i % 7) * 0.025}s`,
          '--c': COLORS[i % COLORS.length],
        };
      }),
    [pieces]
  );
  if (!prefersMotion()) return null;
  return (
    <div className="ath-celebrate" aria-hidden="true">
      {items.map((style, i) => <i key={i} style={style} />)}
    </div>
  );
}
