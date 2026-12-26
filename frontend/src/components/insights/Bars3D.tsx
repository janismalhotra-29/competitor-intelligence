'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from '@phosphor-icons/react';
import { useTheme } from '@/hooks/useTheme';
import type { BarScene, SceneBar, SceneData } from './barScene';

interface Bars3DProps {
  data: SceneData;
  /** Says in words what the picture shows, for people who can't see it */
  description: string;
  onPick?: (pick: NonNullable<SceneBar['pick']>) => void;
  /** Shown when the browser can't draw 3D */
  fallback: React.ReactNode;
}

export function Bars3D({ data, description, onPick, fallback }: Bars3DProps) {
  const { theme } = useTheme();
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<BarScene | null>(null);
  const latest = useRef({ data, onPick });
  const [hover, setHover] = useState<{ bar: SceneBar; x: number; y: number } | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'unsupported'>('loading');

  useEffect(() => {
    latest.current = { data, onPick };
    scene.current?.setData(data);
  }, [data, onPick]);

  useEffect(() => {
    let active = true;
    // The 3D library is large, so it loads only when a scene is on the page
    import('./barScene')
      .then(({ BarScene }) => {
        if (!active || !host.current) return;
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        scene.current = new BarScene(host.current, calm, setHover, (bar) => bar.pick && latest.current.onPick?.(bar.pick));
        scene.current.setData(latest.current.data);
        setState('ready');
      })
      .catch(() => active && setState('unsupported'));
    return () => {
      active = false;
      scene.current?.destroy();
      scene.current = null;
    };
    // The scene takes its colors from the theme, so it is rebuilt when that changes
  }, [theme]);

  if (state === 'unsupported') return <>{fallback}</>;

  return (
    <>
      <div className="scene" role="group" aria-label={description}>
        <div className="scene-canvas" ref={host} />
        {state === 'loading' && <p className="scene-loading">Drawing…</p>}
        <div className="scene-turn">
          <button type="button" onClick={() => scene.current?.turn(-1)} aria-label="Turn left">
            <ArrowLeft size={18} />
          </button>
          <button type="button" onClick={() => scene.current?.turn(1)} aria-label="Turn right">
            <ArrowRight size={18} />
          </button>
        </div>
        {hover && (
          <div className="tip" style={{ left: hover.x, top: hover.y }}>
            <b>{hover.bar.title}</b>
            <span>{hover.bar.detail}</span>
          </div>
        )}
      </div>
      {/* On a phone there is no room for names beside the rows */}
      <p className="keys scene-keys">
        {data.rows.map((row) => (
          <span key={row.id}>
            <i style={{ background: row.color }} />
            {row.label}
          </span>
        ))}
      </p>
    </>
  );
}
