'use client';

import React, { useEffect, useRef, useState } from 'react';

interface LayerViewProps {
  before: string;
  after: string;
  marked?: string;
}

/** The two versions of a page as sheets in space, with the differences floating on top. */
export function LayerView({ before, after, marked }: LayerViewProps) {
  // Starts flat and lifts apart, which shows that these are layers of one page
  const [spread, setSpread] = useState(0);
  const [angle, setAngle] = useState(-28);
  const drag = useRef<{ x: number; angle: number } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setSpread(55), 120);
    return () => clearTimeout(timer);
  }, []);

  const layers = [
    { label: 'Before', src: before },
    { label: 'After', src: after },
    ...(marked ? [{ label: 'What differs', src: marked }] : []),
  ];

  return (
    <div className="layers">
      <div
        className="layers-stage"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, angle };
        }}
        onPointerMove={(e) => {
          if (drag.current) setAngle(Math.max(-60, Math.min(60, drag.current.angle + (e.clientX - drag.current.x) * 0.25)));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <div className="layers-turn" style={{ transform: `rotateX(56deg) rotateZ(${angle}deg)` }}>
          {layers.map((layer, i) => (
            <figure key={layer.label} style={{ transform: `translateZ(${(i - (layers.length - 1) / 2) * spread * 2.2}px)` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={layer.src} alt={layer.label} draggable={false} />
              <figcaption>{layer.label}</figcaption>
            </figure>
          ))}
        </div>
      </div>
      <label className="layers-range">
        Distance between layers
        <input type="range" min={0} max={100} value={spread} onChange={(e) => setSpread(Number(e.target.value))} />
      </label>
    </div>
  );
}
