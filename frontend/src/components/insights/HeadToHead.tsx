'use client';

import React, { useState } from 'react';
import { domainOf, parseFeatures } from '@/lib/format';
import { DAY_MS, changesBetween, competitorColors, entryPrice, formatMoney, impactOf } from '@/lib/insights';
import type { Change, Competitor, PricingPlan } from '@/types';

const DAYS = 90;

interface HeadToHeadProps {
  competitors: Competitor[];
  changesMap: Record<string, Change[]>;
  pricingMap: Record<string, PricingPlan[]>;
  now: number;
}

export function HeadToHead({ competitors, changesMap, pricingMap, now }: HeadToHeadProps) {
  const [ids, setIds] = useState<[string, string]>([competitors[0].id, competitors[1].id]);
  const colors = competitorColors(competitors);

  // Someone chosen earlier may have been removed since
  const first = competitors.find((c) => c.id === ids[0]) ?? competitors[0];
  const second = competitors.find((c) => c.id === ids[1] && c.id !== first.id) ?? competitors.find((c) => c.id !== first.id)!;
  const sides = [first, second].map((competitor) => {
    const plans = pricingMap[competitor.id] ?? [];
    const recent = changesBetween(changesMap[competitor.id] ?? [], now - DAYS * DAY_MS, Infinity);
    return {
      competitor,
      name: domainOf(competitor.url),
      color: colors[competitor.id].css,
      price: entryPrice(plans),
      features: new Set(plans.flatMap((p) => parseFeatures(p.features))).size,
      changes: recent.length,
      major: recent.filter((c) => impactOf(c) === 3).length,
    };
  });
  const [a, b] = sides;

  const comparable = a.price && b.price && a.price.currency === b.price.currency;
  const measures = [
    { label: 'Cheapest paid plan', values: comparable ? [a.price!.amount, b.price!.amount] : [0, 0], text: sides.map((s) => (s.price ? formatMoney(s.price) : 'Not found')) },
    { label: 'Features listed', values: [a.features, b.features], text: [`${a.features}`, `${b.features}`] },
    { label: `Changes in ${DAYS} days`, values: [a.changes, b.changes], text: [`${a.changes}`, `${b.changes}`] },
    { label: 'High impact changes', values: [a.major, b.major], text: [`${a.major}`, `${b.major}`] },
  ];

  const findings: string[] = [];
  if (comparable && a.price!.amount !== b.price!.amount) {
    const [cheap, dear] = a.price!.amount < b.price!.amount ? [a, b] : [b, a];
    findings.push(`${cheap.name} is ${formatMoney({ currency: cheap.price!.currency, amount: dear.price!.amount - cheap.price!.amount })} a month cheaper to start.`);
  }
  if (a.features !== b.features) {
    const [more, less] = a.features > b.features ? [a, b] : [b, a];
    findings.push(`${more.name} lists ${more.features} features, against ${less.features}.`);
  }
  if (a.changes !== b.changes) findings.push(`${(a.changes > b.changes ? a : b).name} changes its page more often.`);

  const choose = (side: 0 | 1, id: string) => {
    const next: [string, string] = [first.id, second.id];
    // Picking the one on the other side swaps them
    if (next[1 - side] === id) next[1 - side] = next[side];
    next[side] = id;
    setIds(next);
  };

  return (
    <section className="panel versus" aria-labelledby="versus-title">
      <h2 id="versus-title">Head to head</h2>
      <div className="versus-picks">
        {([0, 1] as const).map((side) => (
          <label key={side} style={{ '--side': sides[side].color } as React.CSSProperties}>
            <span className="visually-hidden">{side === 0 ? 'First competitor' : 'Second competitor'}</span>
            <select value={sides[side].competitor.id} onChange={(e) => choose(side, e.target.value)}>
              {competitors.map((c) => (
                <option key={c.id} value={c.id}>
                  {domainOf(c.url)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <dl className="versus-rows">
        {measures.map(({ label, values, text }) => {
          const most = Math.max(1, ...values);
          return (
            <div key={label}>
              <dt>{label}</dt>
              {([0, 1] as const).map((side) => (
                <dd key={side} className={side === 0 ? 'versus-left' : 'versus-right'}>
                  <b>{text[side]}</b>
                  <span className="versus-track" aria-hidden="true">
                    <span style={{ width: `${(values[side] / most) * 100}%`, background: sides[side].color }} />
                  </span>
                </dd>
              ))}
            </div>
          );
        })}
      </dl>
      {findings.length > 0 && (
        <p className="versus-verdict" aria-live="polite">
          {findings.join(' ')}
        </p>
      )}
    </section>
  );
}
