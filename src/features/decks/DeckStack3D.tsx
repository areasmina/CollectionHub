import { useEffect, useRef } from 'react';
import { reducedMotion } from '../../lib/haptics';

export const clampDeg = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));

/** Interactive CSS 3D extruded 100-card deck pile: responds to mouse, finger drag-tilt, and phone gyroscope. */
export function DeckStack3D({ img, totalCards }: { img?: string; totalCards: number }) {
  const stageRef = useRef<HTMLSpanElement>(null);
  const touch0 = useRef<{ x: number; y: number } | null>(null);
  const raf = useRef(0);

  useEffect(() => () => {
    if (raf.current) cancelAnimationFrame(raf.current);
  }, []);

  const setTilt = (rx: number | null, ry: number | null, gx = 35, gy = 25, active = false) => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const pile = stageRef.current?.querySelector<HTMLElement>('.dstack-pile');
      if (!pile) return;
      pile.classList.toggle('interacting', active);
      if (rx === null || ry === null) {
        pile.style.removeProperty('--rx');
        pile.style.removeProperty('--ry');
        pile.style.removeProperty('--gx');
        pile.style.removeProperty('--gy');
      } else {
        pile.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
        pile.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
        pile.style.setProperty('--gx', `${gx.toFixed(1)}%`);
        pile.style.setProperty('--gy', `${gy.toFixed(1)}%`);
      }
    });
  };

  return (
    <span
      ref={stageRef}
      className="cart dstack-stage"
      aria-hidden="true"
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || reducedMotion() || !stageRef.current) return;
        const r = stageRef.current.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const nx = (e.clientX - r.left) / r.width - 0.5;
        const ny = (e.clientY - r.top) / r.height - 0.5;
        setTilt(clampDeg(-ny * 32, 16), clampDeg(nx * 40, 20), (nx + 0.5) * 100, (ny + 0.5) * 100, true);
      }}
      onPointerLeave={() => setTilt(null, null)}
      onTouchStart={(e) => {
        const t = e.touches[0];
        if (t) touch0.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchMove={(e) => {
        if (reducedMotion() || !touch0.current || !e.touches[0]) return;
        const dx = e.touches[0].clientX - touch0.current.x;
        const dy = e.touches[0].clientY - touch0.current.y;
        if (Math.abs(dx) <= 8) return;
        setTilt(
          clampDeg(8 - dy * 0.22, 18),
          clampDeg(-10 + dx * 0.28, 22),
          clampDeg(50 + dx * 0.4, 90),
          clampDeg(35 - dy * 0.3, 80),
          true,
        );
      }}
      onTouchEnd={() => {
        touch0.current = null;
        setTilt(null, null);
      }}
      onTouchCancel={() => {
        touch0.current = null;
        setTilt(null, null);
      }}
    >
      <span className="dstack-pile">
        <span className="dstack-base" />
        <span className="dstack-mid dstack-mid-1" />
        <span className="dstack-mid dstack-mid-2" />
        <span className="dstack-edge dstack-edge-right" />
        <span className="dstack-edge dstack-edge-left" />
        <span className="dstack-edge dstack-edge-bottom" />
        <span className="dstack-top">
          {img ? <img src={img.replace('/small/', '/normal/')} alt="" loading="lazy" /> : <span className="dstack-blank">{totalCards || 100}</span>}
          <span className="dstack-glare" />
        </span>
      </span>
    </span>
  );
}
