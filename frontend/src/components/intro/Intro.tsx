'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play } from '@phosphor-icons/react';
import { Sparkbars } from '@/components/insights/Sparkbars';
import { competitorHref } from '@/hooks/useView';
import { describeChange, domainOf, plural, timeAgo } from '@/lib/format';
import { DAY_MS, WEEK_MS, changesBetween, competitorColors, entryPrice, formatMoney } from '@/lib/insights';
import type { Change, Competitor, PricingPlan } from '@/types';
import { ringFor } from './orbit';
import type { OrbitScene } from './orbitScene';

/** More than this would not fit around the middle. The list has everyone. */
const MOST_ON_TABLE = 8;
const LEAVE_MS = 620;

interface IntroProps {
  competitors: Competitor[];
  changesMap: Record<string, Change[]>;
  pricingMap: Record<string, PricingPlan[]>;
  /** The closing animation starts */
  onLeave: () => void;
  onClose: () => void;
}

const prefersCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The opening screen: you in the middle of a table, your competitors around you, and the whole list one click away. */
export function Intro({ competitors, changesMap, pricingMap, onLeave, onClose }: IntroProps) {
  const [now] = useState(() => Date.now());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [aside, setAside] = useState<string[]>([]);
  const [paused, setPaused] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [flat, setFlat] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const you = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const scene = useRef<OrbitScene | null>(null);
  const dragging = useRef(false);

  // Set once: the lists refresh in the background, and nobody should jump while being watched
  const [rows] = useState(() => {
    const colors = competitorColors(competitors);
    const all = competitors
      .map((c) => ({
        id: c.id,
        domain: domainOf(c.url),
        color: colors[c.id],
        changes: changesMap[c.id] ?? [],
        count: changesBetween(changesMap[c.id] ?? [], now - 30 * DAY_MS, now).length,
        price: entryPrice(pricingMap[c.id] ?? []),
        latest: (changesMap[c.id] ?? []).find((change) => change.hasChanges),
      }))
      .sort((a, b) => b.count - a.count);
    const most = Math.max(1, ...all.map((row) => row.count));
    return all.map((row) => ({ ...row, ring: ringFor(row.count, most) }));
  });
  const onTable = rows.slice(0, MOST_ON_TABLE);
  const showsList = listOpen || flat;

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    element?.focus();
    return () => element?.close();
  }, []);

  useEffect(() => {
    let active = true;
    import('./orbitScene')
      .then(({ OrbitScene }) => {
        if (!active || !host.current || !labels.current || !you.current) return;
        const items = rows.slice(0, MOST_ON_TABLE).map(({ id, ring, count, color }) => ({ id, ring, changes: count, color }));
        scene.current = new OrbitScene(host.current, labels.current, you.current, items, prefersCalm(), {
          onAside: (id, isAside) => setAside((ids) => (isAside ? [...ids.filter((x) => x !== id), id] : ids.filter((x) => x !== id))),
          onDrag: (id) => {
            dragging.current = id !== null;
            if (id) setSelectedId(id);
          },
        });
      })
      // Without 3D the list says the same
      .catch(() => active && setFlat(true));
    return () => {
      active = false;
      scene.current?.destroy();
      scene.current = null;
    };
  }, [rows]);

  useEffect(() => scene.current?.setPaused(paused), [paused]);

  useEffect(() => {
    if (!listOpen) return scene.current?.showList(null);
    const slots = [...(list.current?.querySelectorAll<HTMLElement>('[data-slot]') ?? [])];
    scene.current?.showList(new Map(slots.map((slot) => [slot.dataset.slot ?? '', slot])));
  }, [listOpen]);

  const leave = () => {
    if (leaving) return;
    if (prefersCalm()) return onClose();
    setLeaving(true);
    onLeave();
    scene.current?.leave();
    setTimeout(onClose, LEAVE_MS);
  };

  const movedThisWeek = useMemo(
    () => competitors.filter((c) => changesBetween(changesMap[c.id] ?? [], now - WEEK_MS, now).length > 0).length,
    [competitors, changesMap, now],
  );
  const selected = onTable.find((row) => row.id === selectedId);

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      className={`intro tone${leaving ? ' intro-leaving' : ''}`}
      aria-labelledby="intro-title"
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
    >
      <div className="intro-canvas" ref={host} aria-hidden="true" />
      <div className="intro-page">
        <header className="intro-head">
          <h1 id="intro-title">
            {movedThisWeek > 0
              ? `${movedThisWeek} of your ${plural(competitors.length, 'competitor')} moved this week`
              : 'Your competitors were quiet this week'}
          </h1>
          <p>Every coin is a change in the last 30 days. {showsList ? 'The busiest come first.' : 'The busiest stand closest to you.'}</p>
        </header>

        {showsList ? (
          <ul className="pop-list" ref={list}>
            {rows.map((row, i) => (
              <li key={row.id} style={{ '--own': row.color, '--order': i } as React.CSSProperties}>
                <span className="pop-slot" data-slot={row.id} aria-hidden="true">
                  {(flat || i >= MOST_ON_TABLE) && <i />}
                </span>
                <a className="pop-card" href={competitorHref(row.id)} onClick={onClose}>
                  <span className="pop-name">
                    <b>{row.domain}</b>
                    <span>{row.count > 0 ? `${plural(row.count, 'change')} in 30 days` : 'No changes in 30 days'}</span>
                  </span>
                  <span className="pop-latest">
                    {row.latest ? `${describeChange(row.latest)} (${timeAgo(row.latest.detectedAt)})` : 'Nothing has changed so far.'}
                  </span>
                  <Sparkbars changes={row.changes} color={row.color} now={now} />
                  <span className="pop-price">
                    <b>{row.price ? formatMoney(row.price) : 'No price'}</b>
                    <span>{row.price ? 'a month' : 'saved yet'}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <div />
        )}

        <div className="orbit-labels" ref={labels} hidden={showsList}>
          <button type="button" className="orbit-you" ref={you} onClick={() => setListOpen(true)} aria-label="You. Show everyone">
            You
          </button>
          {onTable.map((row) => (
            <button
              key={row.id}
              type="button"
              data-orbit={row.id}
              className="orbit-item"
              aria-pressed={selectedId === row.id}
              onClick={() => !dragging.current && setSelectedId(selectedId === row.id ? null : row.id)}
            >
              <b>{row.domain}</b>
              <span>{plural(row.count, 'change')}</span>
            </button>
          ))}
        </div>

        <footer className="intro-foot">
          <div className="intro-facts" aria-live="polite">
            {showsList ? (
              <p>Choose a competitor to open its page.</p>
            ) : selected ? (
              <>
                <p>
                  <b>{selected.domain}</b> {selected.price ? `starts at ${formatMoney(selected.price)} a month. ` : 'has no price saved yet. '}
                  {selected.latest ? `${describeChange(selected.latest)} (${timeAgo(selected.latest.detectedAt)})` : 'No changes found so far.'}
                </p>
                <p>
                  <button type="button" className="link-btn" onClick={() => scene.current?.setAside(selected.id, !aside.includes(selected.id))}>
                    {aside.includes(selected.id) ? 'Bring it back' : 'Set it aside'}
                  </button>
                  <a className="link-btn" href={competitorHref(selected.id)} onClick={onClose}>
                    Open its page
                  </a>
                </p>
              </>
            ) : (
              <p>Drag a stack off the table to set it aside, or click one to see its numbers.</p>
            )}
          </div>
          <div className="intro-actions">
            {listOpen && !flat && (
              <button type="button" className="btn" onClick={() => setListOpen(false)}>
                <ArrowLeft size={18} />
                Back to the table
              </button>
            )}
            {!showsList && (
              <>
                <button type="button" className="icon-btn" onClick={() => setPaused(!paused)} aria-label={paused ? 'Keep them moving' : 'Stop them moving'}>
                  {paused ? <Play size={20} /> : <Pause size={20} />}
                </button>
                <button type="button" className="btn" onClick={leave}>
                  Skip
                </button>
                <button type="button" className="btn btn-primary" onClick={() => setListOpen(true)}>
                  Show everyone
                </button>
              </>
            )}
            {showsList && (
              <button type="button" className="btn btn-primary" onClick={leave}>
                Open the dashboard
              </button>
            )}
          </div>
        </footer>
      </div>
    </dialog>
  );
}
