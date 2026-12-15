import { useEffect, useRef } from 'react';

// App-wide interaction effects, mounted once. Everything here is decorative: it never changes
// layout or content, never touches React-managed class names (it only sets data attributes and
// CSS custom properties), and it is skipped entirely for visitors who prefer reduced motion.

const REVEAL = [
  '.landing-process', '.landing-step', '.landing-caveat',
  '.dashboard-experiment-list > li', '.dashboard-experiment-section',
  '.report-surface', '.recommendation-reference-card', '.learner-evidence-reference-card',
  '.learner-profile-reference-card', '.evidence-grid > *', '.ath-card',
].join(',');

const TILT = '.landing-step, .learner-reference-card, .recommendation-reference-card, .review-reference-card';
const SPOT = `.learner-reference-card, .recommendation-reference-card, .review-reference-card, .dashboard-experiment-list > li, .report-surface, .learner-evidence-reference-card, .learner-profile-reference-card, .ath-card`;
const BURST = 'button, a, [role="tab"], summary, .ath-fill-btn';

function prefersReducedMotion() {
  return typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function MotionEffects() {
  const auraRef = useRef(null);
  const burstLayerRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || prefersReducedMotion()) return undefined;
    const root = document.documentElement;
    const cleanups = [];

    // ---------- scroll reveal ----------
    if ('IntersectionObserver' in window && 'MutationObserver' in window) {
      root.classList.add('ath-reveal-on');
      const pending = new Set();
      const reveal = (el) => {
        el.setAttribute('data-ath-in', '');
        pending.delete(el);
        io.unobserve(el);
      };
      // Anything whose top has reached the viewport is shown, even when a clipping ancestor
      // keeps the observer from ever reporting an intersection.
      const reached = (rect) => rect.top < window.innerHeight * 0.96;
      const io = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || reached(entry.boundingClientRect)) reveal(entry.target);
        }
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      const watch = (el) => {
        if (el.hasAttribute('data-ath-in') || pending.has(el)) return;
        pending.add(el);
        io.observe(el);
      };
      const scan = (scope) => {
        if (scope.matches?.(REVEAL)) watch(scope);
        for (const node of scope.querySelectorAll?.(REVEAL) ?? []) watch(node);
      };
      let sweepFrame = 0;
      const sweep = () => {
        sweepFrame = 0;
        for (const el of pending) {
          if (!el.isConnected) { pending.delete(el); io.unobserve(el); continue; }
          if (reached(el.getBoundingClientRect())) reveal(el);
        }
      };
      const onScroll = () => { if (!sweepFrame) sweepFrame = requestAnimationFrame(sweep); };
      scan(document.body);
      const mo = new MutationObserver((mutations) => {
        for (const m of mutations) for (const n of m.addedNodes) if (n.nodeType === 1) scan(n);
      });
      mo.observe(document.body, { childList: true, subtree: true });
      window.addEventListener('scroll', onScroll, { passive: true, capture: true });
      window.addEventListener('resize', onScroll, { passive: true });
      cleanups.push(() => {
        io.disconnect();
        mo.disconnect();
        window.removeEventListener('scroll', onScroll, { capture: true });
        window.removeEventListener('resize', onScroll);
        if (sweepFrame) cancelAnimationFrame(sweepFrame);
        root.classList.remove('ath-reveal-on');
      });
    }

    const finePointer = window.matchMedia('(pointer: fine)').matches;

    // ---------- card tilt + spotlight, and the cursor aura ----------
    let frame = 0;
    let lastEvent = null;
    let tilted = null;
    const aura = auraRef.current;
    const auraPos = { x: window.innerWidth / 2, y: window.innerHeight / 3, tx: window.innerWidth / 2, ty: window.innerHeight / 3 };

    function resetTilt() {
      if (!tilted) return;
      tilted.style.setProperty('--ath-rx', '0deg');
      tilted.style.setProperty('--ath-ry', '0deg');
      tilted = null;
    }

    function tick() {
      frame = 0;
      const event = lastEvent;
      if (event) {
        const target = event.target instanceof Element ? event.target : null;
        const spot = target?.closest(SPOT);
        if (spot) {
          const r = spot.getBoundingClientRect();
          spot.style.setProperty('--ath-mx', `${event.clientX - r.left}px`);
          spot.style.setProperty('--ath-my', `${event.clientY - r.top}px`);
        }
        const tilt = target?.closest(TILT);
        if (tilt !== tilted) resetTilt();
        if (tilt) {
          const r = tilt.getBoundingClientRect();
          const px = (event.clientX - r.left) / r.width - 0.5;
          const py = (event.clientY - r.top) / r.height - 0.5;
          tilt.style.setProperty('--ath-rx', `${(-py * 7).toFixed(2)}deg`);
          tilt.style.setProperty('--ath-ry', `${(px * 9).toFixed(2)}deg`);
          tilted = tilt;
        }
        auraPos.tx = event.clientX;
        auraPos.ty = event.clientY;
      }
      if (aura) {
        auraPos.x += (auraPos.tx - auraPos.x) * 0.16;
        auraPos.y += (auraPos.ty - auraPos.y) * 0.16;
        aura.style.translate = `${auraPos.x}px ${auraPos.y}px`;
        if (Math.abs(auraPos.tx - auraPos.x) > 0.5 || Math.abs(auraPos.ty - auraPos.y) > 0.5) frame = requestAnimationFrame(tick);
      }
      lastEvent = null;
    }

    if (finePointer) {
      const onMove = (event) => {
        lastEvent = event;
        if (aura) aura.dataset.active = 'true';
        if (!frame) frame = requestAnimationFrame(tick);
      };
      const onLeave = () => {
        resetTilt();
        if (aura) aura.dataset.active = 'false';
      };
      window.addEventListener('pointermove', onMove, { passive: true });
      document.addEventListener('pointerleave', onLeave);
      window.addEventListener('blur', onLeave);
      cleanups.push(() => {
        window.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerleave', onLeave);
        window.removeEventListener('blur', onLeave);
        if (frame) cancelAnimationFrame(frame);
        resetTilt();
      });
    }

    // ---------- click burst ----------
    const layer = burstLayerRef.current;
    const onDown = (event) => {
      if (!layer || event.button !== 0) return;
      const target = event.target instanceof Element ? event.target.closest(BURST) : null;
      if (!target || target.matches(':disabled')) return;
      const burst = document.createElement('span');
      burst.className = 'ath-burst';
      burst.style.left = `${event.clientX}px`;
      burst.style.top = `${event.clientY}px`;
      for (let i = 0; i < 8; i += 1) {
        const spark = document.createElement('i');
        spark.style.setProperty('--a', `${i * 45 + 22}deg`);
        burst.appendChild(spark);
      }
      layer.appendChild(burst);
      window.setTimeout(() => burst.remove(), 700);
    };
    window.addEventListener('pointerdown', onDown, { passive: true });
    cleanups.push(() => window.removeEventListener('pointerdown', onDown));

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return (
    <>
      <div className="ath-scroll-progress" aria-hidden="true" />
      <div className="ath-cursor-aura" ref={auraRef} aria-hidden="true" data-active="false" />
      <div className="ath-burst-layer" ref={burstLayerRef} aria-hidden="true" />
    </>
  );
}
