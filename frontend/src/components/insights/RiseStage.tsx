'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Pause, Play } from '@phosphor-icons/react';
import { Segmented } from '@/components/ui/Segmented';
import { useTheme } from '@/hooks/useTheme';
import { competitorHref } from '@/hooks/useView';
import { WEEK_MS } from '@/lib/insights';
import { RISE_WEEKS, firstOf, riseOf, riseStory, showValue, type RiseMode } from '@/lib/rise';
import type { Change, Competitor, OwnCompany, PriceRecord, PricingPlan } from '@/types';
import type { RiseScene } from './riseScene';

interface RiseStageProps {
  competitors: Competitor[];
  changesMap: Record<string, Change[]>;
  pricingMap: Record<string, PricingPlan[]>;
  priceHistoryMap: Record<string, PriceRecord[]>;
  company: OwnCompany | null;
  now: number;
  onEditCompany: () => void;
}

/** The 3D model on the home page, with the same facts as a list beside it. */
export function RiseStage({ competitors, changesMap, pricingMap, priceHistoryMap, company, now, onEditCompany }: RiseStageProps) {
  const { theme } = useTheme();
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<RiseScene | null>(null);
  const [chosen, setChosen] = useState<RiseMode | null>(null);
  const [week, setWeek] = useState(RISE_WEEKS);
  const [playing, setPlaying] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [drawn, setDrawn] = useState<'loading' | 'ready' | 'unsupported'>('loading');

  const price = useMemo(() => riseOf('price', { competitors, changesMap, pricingMap, priceHistoryMap, company }, now), [competitors, changesMap, pricingMap, priceHistoryMap, company, now]);
  const hasPrices = price.rows.some((row) => row.values.at(-1) !== null);
  const mode = chosen ?? (hasPrices ? 'price' : 'changes');
  const rise = useMemo(
    () => (mode === 'price' ? price : riseOf('changes', { competitors, changesMap, pricingMap, priceHistoryMap, company }, now)),
    [mode, price, competitors, changesMap, pricingMap, priceHistoryMap, company, now],
  );
  // The lists refresh every few seconds; the model is only rebuilt when a number is different
  const key = JSON.stringify(rise);
  const latest = useRef(rise);

  useEffect(() => {
    let active = true;
    import('./riseScene')
      .then(({ RiseScene }) => {
        if (!active || !host.current) return;
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        scene.current = new RiseScene(host.current, calm, { onWeek: setWeek, onEnd: () => setPlaying(false), onPick: setPicked });
        scene.current.setData(latest.current);
        setDrawn('ready');
        if (!calm) {
          setWeek(scene.current.play());
          setPlaying(true);
        }
      })
      // The list beside it says the same
      .catch(() => active && setDrawn('unsupported'));
    return () => {
      active = false;
      scene.current?.destroy();
      scene.current = null;
    };
    // The scene takes its colors from the theme, so it is rebuilt when that changes
  }, [theme]);

  useEffect(() => {
    latest.current = JSON.parse(key);
    scene.current?.setData(latest.current);
  }, [key]);

  useEffect(() => scene.current?.pick(picked), [picked]);

  const togglePlay = () => {
    if (playing) scene.current?.pause();
    else if (scene.current) setWeek(scene.current.play());
    setPlaying(!playing);
  };

  const date = week >= RISE_WEEKS ? 'Today' : new Date(now - (RISE_WEEKS - week) * WEEK_MS).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
  const own = rise.own;

  return (
    <section className="rise" aria-labelledby="rise-title">
      <div className="rise-head">
        <div>
          <h2 id="rise-title">{mode === 'price' ? 'Who is raising prices?' : 'Who changes the most?'}</h2>
          <p>
            {mode === 'price' ? 'A higher tower means a higher price.' : 'Each tower is a company. It grows each time the company changes its website.'}
            {own && ' The pink ring is your price. Above it means more expensive than you.'}
          </p>
        </div>
        <Segmented
          label="What the towers show"
          value={mode}
          onChange={setChosen}
          options={[
            { value: 'price', label: 'Prices' },
            { value: 'changes', label: 'Changes' },
          ]}
        />
      </div>

      <div className="rise-body">
        {drawn !== 'unsupported' && (
          <div className="rise-view">
            <div className="rise-canvas" ref={host} />
            {drawn === 'loading' && <p className="scene-loading">Building the model…</p>}
            <div className="rise-time">
              <button type="button" className="btn btn-primary" onClick={togglePlay} disabled={drawn !== 'ready'}>
                {playing ? <Pause size={18} weight="fill" /> : <Play size={18} weight="fill" />}
                {playing ? 'Pause' : 'Play 12 weeks'}
              </button>
              <input
                type="range"
                min={0}
                max={RISE_WEEKS}
                value={week}
                aria-label="Week"
                aria-valuetext={date}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setPlaying(false);
                  setWeek(next);
                  scene.current?.setWeek(next);
                }}
              />
              <b>{date}</b>
            </div>
          </div>
        )}

        <div className="rise-side">
          <p>{mode === 'price' ? 'Light part: added in the last 12 weeks. Empty box: taken away. Click a company to see more.' : 'Counted over the last 12 weeks. Click a company to see more.'}</p>
          <ol>
            {rise.rows.map((row) => {
              const [first, last] = [firstOf(row), row.values.at(-1) ?? null];
              const gap = mode === 'price' && first !== null && last !== null ? last - first : 0;
              const story = riseStory(rise, row);
              const isOpen = picked === row.id;
              return (
                <li key={row.id} style={{ '--own': row.color } as React.CSSProperties} className={isOpen ? 'is-open' : undefined}>
                  <button type="button" aria-expanded={isOpen} onClick={() => setPicked(isOpen ? null : row.id)}>
                    <span>{row.name}</span>
                    {gap !== 0 && (
                      <em>
                        {gap > 0 ? <ArrowUp size={16} weight="bold" aria-label="up" /> : <ArrowDown size={16} weight="bold" aria-label="down" />}
                        {showValue(rise, Math.abs(gap))}
                      </em>
                    )}
                    <b>{showValue(rise, last)}</b>
                  </button>
                  {isOpen && (
                    <div className="rise-story">
                      <p>{story.moved}</p>
                      {story.you && <p>{story.you}</p>}
                      <a className="link-btn" href={competitorHref(row.id)}>
                        See everything about it
                      </a>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          {mode === 'price' && company && (
            <p className="rise-own">
              {own ? (
                <>
                  <span>{own.name} (you)</span>
                  <b>{showValue(rise, own.value)}</b>
                </>
              ) : (
                <button type="button" className="btn" onClick={onEditCompany}>
                  Add your price to compare
                </button>
              )}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
