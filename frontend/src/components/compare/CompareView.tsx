'use client';

import React, { useState } from 'react';
import { Check } from '@phosphor-icons/react';
import { useBattlecard } from '@/hooks/useBattlecard';
import { HeadToHead } from '@/components/insights/HeadToHead';
import { PriceTowers } from '@/components/insights/PriceTowers';
import { downloadMarkdown, formatPeriod, plural } from '@/lib/format';
import type { Change, Competitor, PricingPlan } from '@/types';

interface CompareViewProps {
  tracked: Competitor[];
  changesMap: Record<string, Change[]>;
  pricingMap: Record<string, PricingPlan[]>;
}

export function CompareView({ tracked, changesMap, pricingMap }: CompareViewProps) {
  const [now] = useState(() => Date.now());
  const { queries } = useBattlecard();
  const { battlecard, error, loading } = queries;

  if (loading) return <p className="empty" role="status">Loading the comparison…</p>;
  if (error || !battlecard) return <p className="empty" role="alert">The comparison didn&apos;t load. Check that the backend is running, then reload the page.</p>;

  const { competitors, featureMatrix } = battlecard;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Compare</h1>
          <p className="lede">Plans, prices and features, as published on each competitor&apos;s own page.</p>
        </div>
        {competitors.length > 0 && (
          <button type="button" className="btn" onClick={() => downloadMarkdown(`comparison-${new Date().toISOString().slice(0, 10)}.md`, battlecard.markdownReport)}>
            Download comparison
          </button>
        )}
      </div>

      {tracked.length > 1 && (
        <div className="duo duo-even">
          <HeadToHead competitors={tracked} changesMap={changesMap} pricingMap={pricingMap} now={now} />
          <PriceTowers competitors={tracked} pricingMap={pricingMap} />
        </div>
      )}

      {competitors.length === 0 ? (
        <p className="empty">Add a competitor on the Overview page to compare plans and features.</p>
      ) : (
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Comparison table">
          <table className="compare">
            <thead>
              <tr>
                <td />
                {competitors.map((c) => (
                  <th key={c.id} scope="col">
                    {c.domain.replace(/^www\./, '')}
                    <span className="muted">{plural(c.totalChanges, 'change')} so far</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="compare-plans">
                <th scope="row">Plans</th>
                {competitors.map((c) => (
                  <td key={c.id}>
                    {c.pricingTiers.length === 0 ? (
                      <span className="muted">No prices found</span>
                    ) : (
                      <dl>
                        {c.pricingTiers.map((tier, i) => (
                          <div key={i}>
                            <dt>{tier.name}</dt>
                            <dd>
                              <b>{tier.price ?? 'Not listed'}</b> <span className="muted">{formatPeriod(tier.period)}</span>
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </td>
                ))}
              </tr>
              {featureMatrix.map((row) => (
                <tr key={row.feature}>
                  <th scope="row">{row.feature}</th>
                  {competitors.map((c) => (
                    <td key={c.id}>
                      {row.availability[c.domain] ? (
                        <Check size={20} weight="bold" aria-label="Listed" />
                      ) : (
                        <span className="muted">Not listed</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {competitors.length > 0 && featureMatrix.length === 0 && (
        <p className="empty">No features yet. They are read from pricing pages once an OpenAI key is set in the backend.</p>
      )}
    </>
  );
}
