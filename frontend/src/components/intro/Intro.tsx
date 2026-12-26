'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from '@phosphor-icons/react';
import { competitorHref } from '@/hooks/useView';
import { describeChange, domainOf, plural, timeAgo } from '@/lib/format';
import { DAY_MS, WEEK_MS, changesBetween, competitorColors, entryPrice, formatMoney } from '@/lib/insights';
import type { Change, Competitor, PricingPlan } from '@/types';
import { Block } from './Block';
import { OrbitField, RINGS, ringFor, ringSize } from './orbitField';

/** More than this would not fit around the middle */
const MOST_SHOWN = 8;
const LEAVE_MS = 520;

interface IntroProps {
  competitors: Competitor[];
  changesMap: Record<string, Change[]>;
  pricingMap: Record<string, PricingPlan[]>;
  onClose: () => void;
}

const prefersCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The opening screen: you in the middle, with your competitors moving around you. */
export function Intro({ competitors, changesMap, pricingMap, onClose }: IntroProps) {
  const [now] = useState(() => Date.now());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [aside, setAside] = useState<string[]>([]);
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const dialog = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const tether = useRef<SVGLineElement>(null);
  const field = useRef<OrbitField | null>(null);
  const dragging = useRef(false);

  // Set once: the lists refresh in the background, and nobody should jump while being watched
  const [shown] = useState(() => {
    const colors = competitorColors(competitors);
    const rows = competitors
      .map((c) => ({
        id: c.id,
        domain: domainOf(c.url),
        color: colors[c.id],
        count: changesBetween(changesMap[c.id] ?? [], now - 30 * DAY_MS, now).length,
        price: entryPrice(pricingMap[c.id] ?? []),
        latest: (changesMap[c.id] ?? []).find((change) => change.hasChanges),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, MOST_SHOWN);
    const most = Math.max(1, ...rows.map((row) => row.count));
    return rows.map((row) => ({ ...row, ring: ringFor(row.count, most), height: 14 + (row.count / most) * 46 }));
  });

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    element?.focus();
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (!host.current || !tether.current) return;
    const element = host.current;
    const measure = new ResizeObserver(() => setSize({ width: element.clientWidth, height: element.clientHeight }));
    measure.observe(element);
    field.current = new OrbitField(element, tether.current, shown, prefersCalm(), {
      onMode: (id, isAside) => setAside((list) => (isAside ? [...list.filter((x) => x !== id), id] : list.filter((x) => x !== id))),
      onDrag: (id) => {
        dragging.current = id !== null;
        if (id) setSelectedId(id);
      },
    });
    return () => {
      measure.disconnect();
      field.current?.destroy();
    };
  }, [shown]);

  useEffect(() => field.current?.setPaused(paused), [paused]);

  const leave = () => {
    if (leaving) return;
    if (prefersCalm()) return onClose();
    setLeaving(true);
    field.current?.leave();
    setTimeout(onClose, LEAVE_MS);
  };

  const movedThisWeek = useMemo(
    () => competitors.filter((c) => changesBetween(changesMap[c.id] ?? [], now - WEEK_MS, now).length > 0).length,
    [competitors, changesMap, now],
  );
  const selected = shown.find((row) => row.id === selectedId);
  const ring = ringSize(size.width, size.height);
  const hidden = competitors.length - shown.length;

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      className={`intro${leaving ? ' intro-leaving' : ''}`}
      aria-labelledby="intro-title"
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
    >
      <div className="intro-page">
        <header className="intro-head">
          <h1 id="intro-title">
            {movedThisWeek > 0
              ? `${movedThisWeek} of your ${plural(competitors.length, 'competitor')} moved this week`
              : 'Your competitors were quiet this week'}
          </h1>
          <p>The closer and taller a block, the more its page changed in the last 30 days.</p>
        </header>

        <div className="orbit" ref={host}>
          <svg className="orbit-rings" aria-hidden="true">
            {RINGS.map((share) => (
              <ellipse key={share} rx={ring.x * share} ry={ring.y * share} pathLength={1} />
            ))}
            <line ref={tether} x1="0" y1="0" x2="0" y2="0" />
          </svg>
          <div className="orbit-you">
            <b>You</b>
            <Block height={40} color="var(--btn)" />
          </div>
          {shown.map((row) => (
            <button
              key={row.id}
              type="button"
              data-orbit={row.id}
              className={`orbit-item${aside.includes(row.id) ? ' orbit-aside' : ''}`}
              aria-pressed={selectedId === row.id}
              onClick={() => !dragging.current && setSelectedId(selectedId === row.id ? null : row.id)}
            >
              <Block height={row.height} color={row.color} />
              <b>{row.domain}</b>
              <span>{plural(row.count, 'change')}</span>
            </button>
          ))}
        </div>

        <footer className="intro-foot">
          <div className="intro-facts" aria-live="polite">
            {selected ? (
              <>
                <p>
                  <b>{selected.domain}</b> {selected.price ? `starts at ${formatMoney(selected.price)} a month. ` : 'has no price saved yet. '}
                  {selected.latest ? `${describeChange(selected.latest)} (${timeAgo(selected.latest.detectedAt)})` : 'No changes found so far.'}
                </p>
                <p>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => field.current?.setAside(selected.id, !aside.includes(selected.id))}
                  >
                    {aside.includes(selected.id) ? 'Bring it back' : 'Set it aside'}
                  </button>
                  <a className="link-btn" href={competitorHref(selected.id)} onClick={onClose}>
                    Open its page
                  </a>
                </p>
              </>
            ) : (
              <p>
                Drag a competitor to the side to set it aside, or click one to see its numbers.
                {hidden > 0 && ` ${plural(hidden, 'more', 'more')} in the dashboard.`}
              </p>
            )}
          </div>
          <div className="intro-actions">
            <button type="button" className="icon-btn" onClick={() => setPaused(!paused)} aria-label={paused ? 'Keep them moving' : 'Stop them moving'}>
              {paused ? <Play size={20} /> : <Pause size={20} />}
            </button>
            <button type="button" className="btn btn-primary" onClick={leave}>
              Open the dashboard
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
