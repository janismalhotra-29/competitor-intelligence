'use client';

import React, { useMemo } from 'react';
import { domainOf } from '@/lib/format';
import { competitorColors, formatMoney, mainCurrency, parsePrice } from '@/lib/insights';
import { ownPrice } from '@/lib/standing';
import type { Competitor, OwnCompany, PricingPlan } from '@/types';
import { Bars3D } from './Bars3D';
import type { SceneData } from './barScene';

interface PriceTowersProps {
  competitors: Competitor[];
  pricingMap: Record<string, PricingPlan[]>;
  company: OwnCompany | null;
}

export function PriceTowers({ competitors, pricingMap, company }: PriceTowersProps) {
  const { data, hidden } = useMemo(() => {
    const colors = competitorColors(competitors);
    const priced = competitors.map((competitor) => ({
      competitor,
      plans: (pricingMap[competitor.id] ?? [])
        .map((plan) => ({ name: plan.name, money: parsePrice(plan.price, plan.period) }))
        .flatMap(({ name, money }) => (money && money.amount > 0 ? [{ name, money }] : []))
        .sort((a, b) => a.money.amount - b.money.amount),
    }));
    const currency = mainCurrency(priced.map((p) => p.plans[0]?.money ?? null));
    const shown = priced.map((p) => ({ ...p, plans: p.plans.filter((plan) => plan.money.currency === currency) })).filter((p) => p.plans.length > 0);
    const price = ownPrice(company);
    const own = price?.currency === currency ? price : null;
    const highest = Math.max(1, own?.amount ?? 0, ...shown.flatMap((p) => p.plans.map((plan) => plan.money.amount)));
    const columns = Math.max(0, ...shown.map((p) => p.plans.length));

    const scene: SceneData = {
      rows: shown.map(({ competitor }) => ({ id: competitor.id, label: domainOf(competitor.url), color: colors[competitor.id] })),
      columns: Array.from({ length: columns }, (_, i) => (i === 0 ? 'Cheapest' : i === 1 ? 'Next plan' : i === 2 ? 'Third plan' : '')),
      bars: shown.flatMap(({ competitor, plans }, row) =>
        plans.map((plan, col) => ({
          row,
          col,
          value: plan.money.amount / highest,
          title: `${domainOf(competitor.url)} ${plan.name}`,
          detail: `${formatMoney(plan.money)} a month`,
          tag: formatMoney(plan.money),
        })),
      ),
    };
    if (own && shown.length > 0) {
      scene.rows.push({ id: 'own', label: `${company!.name} (you)`, color: 'var(--ink)' });
      scene.bars.push({
        row: shown.length,
        col: 0,
        value: own.amount / highest,
        title: `${company!.name} (you)`,
        detail: `${formatMoney(own)} a month`,
        tag: formatMoney(own),
      });
    }
    return { data: scene, hidden: competitors.filter((c) => !shown.some((s) => s.competitor.id === c.id)) };
  }, [competitors, pricingMap, company]);

  if (data.rows.length === 0) return null;

  return (
    <section className="stage" aria-labelledby="towers-title">
      <div className="stage-head">
        <div>
          <h2 id="towers-title">Prices side by side</h2>
          <p>Every paid plan, per month. Drag to turn it.</p>
        </div>
      </div>
      <Bars3D
        data={data}
        description="3D chart of every paid plan's monthly price. The table on this page lists the same prices."
        fallback={<p className="empty">This browser can&apos;t draw 3D. The table lists the same prices.</p>}
      />
      {hidden.length > 0 && <p className="stage-note">Not shown, because there is no price in the same currency: {hidden.map((c) => domainOf(c.url)).join(', ')}.</p>}
    </section>
  );
}
