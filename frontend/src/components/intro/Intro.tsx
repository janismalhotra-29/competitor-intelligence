'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play, PlayCircle, X } from '@phosphor-icons/react';
import { Sparkbars } from '@/components/insights/Sparkbars';
import { competitorHref } from '@/hooks/useView';
import { describeChange, plural, timeAgo } from '@/lib/format';
import { WEEK_MS, changesBetween, formatMoney } from '@/lib/insights';
import type { Change, Competitor, PriceRecord, PricingPlan, Snapshot } from '@/types';
import { CountUp } from './CountUp';
import { toCards, toRows } from './cards';
import type { WheelScene } from './wheelScene';

const LEAVE_MS = 700;
const STORY_STARTS_MS = 4000;

interface IntroProps {
  competitors: Competitor[];
  snapshotsMap: Record<string, Snapshot[]>;
  changesMap: Record<string, Change[]>;
  pricingMap: Record<string, PricingPlan[]>;
  priceHistoryMap: Record<string, PriceRecord[]>;
  /** Left out as long as there is nothing to tell */
  story?: { seconds: number; /** Plays after a few seconds, unless someone touches the wheel first */ startsItself: boolean; onWatch: () => void };
  /** The closing animation starts */
  onLeave: () => void;
  onClose: () => void;
}

const prefersCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The opening screen: everything found about the competitors, on a wheel of cards around you. */
export function Intro({ competitors, snapshotsMap, changesMap, pricingMap, priceHistoryMap, story, onLeave, onClose }: IntroProps) {
  const [now] = useState(() => Date.now());
  // Set once: the lists refresh in the background, and the cards should not change while being watched
  const [rows] = useState(() => toRows({ competitors, snapshotsMap, changesMap, pricingMap, priceHistoryMap }, now));
  const [cards] = useState(() => toCards(rows));
  const [view, setView] = useState<'wheel' | 'detail' | 'list'>('wheel');
  const [front, setFront] = useState(0);
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [flat, setFlat] = useState(cards.length === 0);
  const [ready, setReady] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<WheelScene | null>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    element?.focus();
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (cards.length === 0) return;
    let active = true;
    const start = async () => {
      const [{ WheelScene }, { paintCard }] = await Promise.all([
        import('./wheelScene'),
        import('./paintCard'),
        document.fonts.load('800 80px "Archivo Variable"'),
        document.fonts.load('700 34px "Archivo Variable"'),
      ]);
      if (!active || !host.current) return;
      const style = getComputedStyle(host.current);
      const read = (css: string) => style.getPropertyValue(css.replace(/^var\((.+)\)$/, '$1')).trim();
      const pictures = await Promise.all(
        cards.map(async (card) => ({ canvas: await paintCard(card, read(card.row.color)), color: read(card.row.color) })),
      );
      if (!active || !host.current) return;
      scene.current = new WheelScene(host.current, pictures, { lamp: read('--lamp'), night: read('--night'), frame: read('--ink') }, prefersCalm(), {
        onFront: setFront,
        onPick: (index) => {
          scene.current?.show(index);
          setFront(index);
          setView('detail');
        },
        onTouch: () => setPaused(true),
      });
      setReady(true);
    };
    // Without 3D the list says the same
    start().catch(() => active && setFlat(true));
    return () => {
      active = false;
      scene.current?.destroy();
      scene.current = null;
    };
  }, [cards]);

  useEffect(() => scene.current?.setPaused(paused), [paused]);

  const isWaiting = !!story?.startsItself && ready && !paused && !leaving && view === 'wheel' && !prefersCalm();
  const watch = useRef(() => {});
  useEffect(() => {
    watch.current = () => story?.onWatch();
  });
  useEffect(() => {
    if (!isWaiting) return;
    const timer = setTimeout(() => watch.current(), STORY_STARTS_MS);
    return () => clearTimeout(timer);
  }, [isWaiting]);

  const leave = () => {
    if (leaving) return;
    if (prefersCalm() || flat) return onClose();
    setLeaving(true);
    onLeave();
    scene.current?.leave();
    setTimeout(onClose, LEAVE_MS);
  };

  const openCard = () => {
    scene.current?.show(front);
    setView('detail');
  };

  const back = () => {
    scene.current?.setMode('wheel');
    setView('wheel');
  };

  const showList = () => {
    scene.current?.setMode('list');
    setView('list');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const direction = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!direction || view === 'list' || flat) return;
    e.preventDefault();
    setPaused(true);
    scene.current?.next(direction as 1 | -1);
  };

  const movedThisWeek = useMemo(
    () => competitors.filter((c) => changesBetween(changesMap[c.id] ?? [], now - WEEK_MS, now).length > 0).length,
    [competitors, changesMap, now],
  );
  const card = cards[front];
  const showsList = view === 'list' || flat;

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      className={`intro tone intro-${showsList ? 'list' : view}${leaving ? ' intro-leaving' : ''}`}
      aria-labelledby="intro-title"
      onKeyDown={handleKeyDown}
      onCancel={(e) => {
        e.preventDefault();
        if (view === 'wheel' || flat) leave();
        else back();
      }}
    >
      <div className="intro-canvas" ref={host} aria-hidden="true" />

      <header className="intro-head">
        <div>
          <h1 id="intro-title">
            {movedThisWeek > 0
              ? `${movedThisWeek} of your ${plural(competitors.length, 'competitor')} changed their website this week`
              : 'Your competitors changed nothing this week'}
          </h1>
          <p>We check their websites every night and tell you what is new.</p>
          {story && (
            <button type="button" className={`btn btn-primary intro-watch${isWaiting ? ' is-waiting' : ''}`} style={{ '--wait': `${STORY_STARTS_MS}ms` } as React.CSSProperties} onClick={story.onWatch}>
              <PlayCircle size={26} weight="fill" />
              {isWaiting ? 'The story starts by itself' : `Watch the ${Math.round(story.seconds)}-second story`}
            </button>
          )}
        </div>
        <button type="button" className={`btn${story ? '' : ' btn-primary'}`} onClick={leave}>
          Go to dashboard
        </button>
      </header>

      {!showsList && card && view === 'wheel' && (
        <div className="front">
          <button type="button" className="front-name" style={{ '--letters': card.row.domain.length } as React.CSSProperties} onClick={openCard} aria-label={`Open ${card.row.domain}`}>
            <span key={card.key}>{card.row.domain}</span>
          </button>
          <p className="front-says" key={`${card.key}-says`}>
            {card.caption}
            {card.when && <span>, {card.when}</span>}
          </p>
          <p className="front-hint">Click the card to see more. Scroll to see the next one.</p>
        </div>
      )}

      {view === 'detail' && card && (
        <section className="detail" key={card.key} aria-label={card.row.domain}>
          <h2 style={{ '--own': card.row.color, '--letters': card.row.domain.length } as React.CSSProperties}>{card.row.domain}</h2>
          <p className="detail-says">{card.caption}</p>
          {card.kind === 'change' && card.row.latest && <p>{describeChange(card.row.latest)}</p>}
          <dl>
            <div>
              <dd>
                <CountUp value={card.row.count} />
              </dd>
              <dt>{card.row.count === 1 ? 'change' : 'changes'} in 30 days</dt>
            </div>
            <div>
              <dd>{card.row.price ? <b>{formatMoney(card.row.price)}</b> : <b>None</b>}</dd>
              <dt>{card.row.price ? 'a month to start' : 'price found yet'}</dt>
            </div>
            <div>
              <dd>
                <CountUp value={card.row.checks} />
              </dd>
              <dt>{card.row.checks === 1 ? 'check' : 'checks'} so far</dt>
            </div>
          </dl>
          <Sparkbars changes={card.row.changes} color={card.row.color} now={now} />
          <div className="detail-actions">
            <a className="btn btn-primary" href={competitorHref(card.row.id)} onClick={onClose}>
              See everything about it
            </a>
            <button type="button" className="btn" onClick={back}>
              <X size={18} />
              Back to the wheel
            </button>
          </div>
        </section>
      )}

      {showsList && (
        <ul className="pop-list">
          {rows.map((row, i) => (
            <li key={row.id} style={{ '--own': row.color, '--order': i } as React.CSSProperties}>
              <a className="pop-card" href={competitorHref(row.id)} onClick={onClose}>
                <span className="pop-name">
                  <b>{row.domain}</b>
                  <span>{row.news ? row.news.did : 'no changes yet'}</span>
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
      )}

      {!flat && (
        <div className="intro-actions">
          {view === 'list' ? (
            <button type="button" className="btn" onClick={back}>
              <ArrowLeft size={18} />
              Back to the wheel
            </button>
          ) : (
            <>
              {view === 'wheel' && (
                <button type="button" className="icon-btn" onClick={() => setPaused(!paused)} aria-label={paused ? 'Keep it turning' : 'Stop it turning'}>
                  {paused ? <Play size={20} /> : <Pause size={20} />}
                </button>
              )}
              <button type="button" className="icon-btn" onClick={() => scene.current?.next(-1)} aria-label="Previous card">
                <ArrowLeft size={20} />
              </button>
              <button type="button" className="icon-btn" onClick={() => scene.current?.next(1)} aria-label="Next card">
                <ArrowRight size={20} />
              </button>
              {view === 'wheel' && (
                <button type="button" className="btn" onClick={showList}>
                  Show as a list
                </button>
              )}
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
