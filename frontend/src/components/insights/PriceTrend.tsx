'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { domainOf } from '@/lib/format';
import { DAY_MS, competitorColors, entryPrice, entryPriceSeries, formatMoney, mainCurrency, type PricePoint } from '@/lib/insights';
import { ownPrice } from '@/lib/standing';
import type { Competitor, OwnCompany, PriceRecord } from '@/types';

const HEIGHT = 350;
const PAD = { top: 16, right: 196, bottom: 30, left: 44 };
const LABEL_GAP = 20;
const MIN_DAYS = 14;
const MAX_DAYS = 84;

interface PriceTrendProps {
  competitors: Competitor[];
  priceHistoryMap: Record<string, PriceRecord[]>;
  now: number;
  company: OwnCompany | null;
}

/** Prices hold until they change, so the value on a date is the last one recorded before it. */
const priceAt = (points: PricePoint[], time: number) => points.findLast((p) => p.time <= time)?.amount;

/** Pushes labels down until none overlap. Expects them from top to bottom. */
function spreadLabels<T extends { labelY: number }>(labels: T[]): T[] {
  const placed: T[] = [];
  for (const label of labels) {
    placed.push({ ...label, labelY: Math.max(label.labelY, (placed.at(-1)?.labelY ?? -Infinity) + LABEL_GAP) });
  }
  return placed;
}

export function PriceTrend({ competitors, priceHistoryMap, now, company }: PriceTrendProps) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [cursor, setCursor] = useState<number | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const { series, currency, left } = useMemo(() => {
    const colors = competitorColors(competitors);
    const main = mainCurrency(competitors.map((c) => entryPrice(priceHistoryMap[c.id]?.at(-1)?.plans ?? [])));
    const all = competitors.map((c) => ({
      id: c.id,
      name: domainOf(c.url),
      color: colors[c.id],
      points: entryPriceSeries(priceHistoryMap[c.id] ?? [], main),
      hasRecords: (priceHistoryMap[c.id] ?? []).length > 0,
    }));
    return { series: all.filter((s) => s.points.length > 0), currency: main, left: all.filter((s) => s.points.length === 0) };
  }, [competitors, priceHistoryMap]);

  const price = ownPrice(company);
  const own = price?.currency === currency ? price : null;

  const noPriceYet = left.filter((s) => !s.hasRecords);
  const notComparable = left.filter((s) => s.hasRecords);
  const names = (list: typeof left) => list.map((s) => s.name).join(', ');

  const narrow = width < 560;
  const pad = narrow ? { ...PAD, right: 48 } : PAD;
  const oldest = Math.min(now - MIN_DAYS * DAY_MS, ...series.map((s) => s.points[0].time));
  const start = Math.max(oldest, now - MAX_DAYS * DAY_MS);
  const top = Math.max(1, own?.amount ?? 0, ...series.flatMap((s) => s.points.map((p) => p.amount))) * 1.12;
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((s) => top / s <= 5) ?? top;
  const x = (time: number) => pad.left + ((time - start) / (now - start)) * (width - pad.left - pad.right);
  const y = (amount: number) => HEIGHT - pad.bottom - (amount / top) * (HEIGHT - pad.top - pad.bottom);

  const pathOf = (points: PricePoint[]) => {
    const inside = points.filter((p) => p.time > start);
    const first = priceAt(points, start) ?? inside[0].amount;
    const from = priceAt(points, start) === undefined ? inside[0].time : start;
    return `M${x(from)},${y(first)}${inside.map((p) => `H${x(p.time)}V${y(p.amount)}`).join('')}H${x(now)}`;
  };

  // Names sit at the line ends; push apart any that would overlap
  const ends = series.map((s) => ({ ...s, amount: s.points.at(-1)!.amount }));
  if (own && series.length > 0) ends.push({ id: 'own', name: `${company!.name} (you)`, color: 'var(--you)', points: [], hasRecords: true, amount: own.amount });
  ends.sort((a, b) => b.amount - a.amount);
  const labels = spreadLabels(ends.map((s) => ({ ...s, labelY: y(s.amount) })));

  const dateLabel = (time: number) => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const ticks = Array.from({ length: narrow ? 3 : 5 }, (_, i, all = narrow ? 2 : 4) => start + ((now - start) * i) / all);

  return (
    <section className="panel" aria-labelledby="trend-title">
      <h2 id="trend-title">How their prices moved</h2>
      <p className="muted">The cheapest plan of each company, per month. When a line goes up, the price went up.{own && series.length > 0 && ' The dashed line is your price today.'}</p>
      <div className="trend" ref={box}>
        {series.length === 0 ? (
          <p className="empty">No prices recorded yet. The line starts with the first check that finds a price.</p>
        ) : (
          width > 0 && (
            <>
              <svg
                width={width}
                height={HEIGHT}
                role="img"
                aria-label={`Current prices: ${ends.map((s) => `${s.name} ${formatMoney({ currency, amount: s.amount })}`).join(', ')}`}
                onPointerMove={(e) => {
                  const at = e.clientX - e.currentTarget.getBoundingClientRect().left;
                  const time = start + ((at - pad.left) / (width - pad.left - pad.right)) * (now - start);
                  setCursor(Math.min(now, Math.max(start, time)));
                }}
                onPointerLeave={() => setCursor(null)}
              >
                {Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step).map((amount) => (
                  <g key={amount}>
                    <line className="trend-grid" x1={pad.left} x2={width - pad.right} y1={y(amount)} y2={y(amount)} />
                    <text className="trend-axis" x={pad.left - 10} y={y(amount) + 4} textAnchor="end">
                      {formatMoney({ currency, amount })}
                    </text>
                  </g>
                ))}
                {ticks.map((time, i) => (
                  <text key={i} className="trend-axis" x={x(time)} y={HEIGHT - 6} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}>
                    {i === ticks.length - 1 ? 'Today' : dateLabel(time)}
                  </text>
                ))}
                {series.map((s, i) => (
                  <path key={s.id} className="trend-line" d={pathOf(s.points)} pathLength={1} style={{ stroke: s.color, animationDelay: `${i * 0.15}s` }} />
                ))}
                {own && <line className="trend-own" x1={pad.left} x2={x(now)} y1={y(own.amount)} y2={y(own.amount)} />}
                {cursor !== null && <line className="trend-cursor" x1={x(cursor)} x2={x(cursor)} y1={pad.top} y2={HEIGHT - pad.bottom} />}
                {labels.map((s) => (
                  <g key={s.id} className="trend-end">
                    <circle cx={x(now)} cy={y(s.amount)} r={5} style={{ fill: s.color }} />
                    <text x={x(now) + 12} y={s.labelY + 5}>
                      <tspan className="trend-price">{formatMoney({ currency, amount: s.amount })}</tspan>
                      {!narrow && <tspan dx={6}>{s.name.length > 20 ? `${s.name.slice(0, 19)}…` : s.name}</tspan>}
                    </text>
                  </g>
                ))}
              </svg>
              {cursor !== null && (
                <div className="tip" style={{ left: x(cursor), top: pad.top + 8 }}>
                  <b>{dateLabel(cursor)}</b>
                  {series.map((s) => {
                    const amount = priceAt(s.points, cursor);
                    return (
                      <span key={s.id} className="tip-row">
                        <i style={{ background: s.color }} />
                        {s.name}
                        <b>{amount === undefined ? 'Not known' : formatMoney({ currency, amount })}</b>
                      </span>
                    );
                  })}
                </div>
              )}
            </>
          )
        )}
      </div>
      {narrow && series.length > 0 && (
        <p className="keys">
          {series.map((s) => (
            <span key={s.id}>
              <i style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </p>
      )}
      {series.length > 0 && noPriceYet.length > 0 && <p className="muted">No price saved yet: {names(noPriceYet)}. A line starts with the first check that finds one.</p>}
      {series.length > 0 && notComparable.length > 0 && <p className="muted">Not shown, because there is no price in the same currency: {names(notComparable)}.</p>}
    </section>
  );
}
