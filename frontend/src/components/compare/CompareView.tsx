'use client';

import React, { useState } from 'react';
import { Check } from '@phosphor-icons/react';
import { toast } from '@xenon-kit/web';
import { useBattlecard } from '@/hooks/useBattlecard';
import { HeadToHead } from '@/components/insights/HeadToHead';
import { PriceTrend } from '@/components/insights/PriceTrend';
import { PriceTowers } from '@/components/insights/PriceTowers';
import { WhereYouStand } from './WhereYouStand';
import { downloadMarkdown, errorMessage, formatPeriod, plural } from '@/lib/format';
import { hasFeature, toggleFeature } from '@/lib/standing';
import type { Change, Competitor, OwnCompany, PriceRecord, PricingPlan } from '@/types';

interface CompareViewProps {
  tracked: Competitor[];
  changesMap: Record<string, Change[]>;
  pricingMap: Record<string, PricingPlan[]>;
  priceHistoryMap: Record<string, PriceRecord[]>;
  /** Null while it loads, or when it can't be loaded */
  company: OwnCompany | null;
  onSaveCompany: (company: OwnCompany) => Promise<void>;
  onEditCompany: () => void;
}

export function CompareView({ tracked, changesMap, pricingMap, priceHistoryMap, company, onSaveCompany, onEditCompany }: CompareViewProps) {
  const [now] = useState(() => Date.now());
  const { queries } = useBattlecard();
  const { battlecard, error, loading } = queries;

  if (loading) return <p className="empty" role="status">Loading the comparison…</p>;
  if (error || !battlecard) return <p className="empty" role="alert">The comparison didn&apos;t load. Check that the backend is running, then reload the page.</p>;

  const { competitors, featureMatrix } = battlecard;
  const own = company?.name ? company : null;

  const toggle = async (company: OwnCompany, feature: string) => {
    try {
      await onSaveCompany(toggleFeature(company, feature));
    } catch (err: unknown) {
      toast.error("That wasn't saved", { description: errorMessage(err) });
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Compare</h1>
          <p className="lede">Prices and features next to each other, taken from each company&apos;s own website.</p>
        </div>
        {competitors.length > 0 && (
          <button type="button" className="btn" onClick={() => downloadMarkdown(`comparison-${new Date().toISOString().slice(0, 10)}.md`, battlecard.markdownReport)}>
            Download comparison
          </button>
        )}
      </div>

      {company && tracked.length > 0 && <WhereYouStand company={company} competitors={tracked} pricingMap={pricingMap} featureMatrix={featureMatrix} onEdit={onEditCompany} />}

      {tracked.length > 1 && (
        <div className="duo duo-even">
          <HeadToHead competitors={tracked} changesMap={changesMap} pricingMap={pricingMap} now={now} />
          <PriceTowers competitors={tracked} pricingMap={pricingMap} company={own} />
        </div>
      )}

      {tracked.length > 0 && (
        <div className="block">
          <PriceTrend competitors={tracked} priceHistoryMap={priceHistoryMap} now={now} company={own} />
        </div>
      )}

      {competitors.length === 0 ? (
        <p className="empty">Add a competitor on the home page to compare plans and features.</p>
      ) : (
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Comparison table">
          <table className="compare">
            <thead>
              <tr>
                <td />
                {own && (
                  <th scope="col" className="is-own">
                    {own.name}
                    <span className="muted">You</span>
                  </th>
                )}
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
                {own && (
                  <td className="is-own">
                    {own.price ? (
                      <dl>
                        <div>
                          <dt>Cheapest paid plan</dt>
                          <dd>
                            <b>{own.price}</b> <span className="muted">a month</span>
                          </dd>
                        </div>
                      </dl>
                    ) : (
                      <button type="button" className="link-btn" onClick={onEditCompany}>
                        Add your price
                      </button>
                    )}
                  </td>
                )}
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
                  {own && (
                    <td className="is-own">
                      <input
                        type="checkbox"
                        aria-label={`You offer ${row.feature}`}
                        checked={hasFeature(own, row.feature)}
                        onChange={() => void toggle(own, row.feature)}
                      />
                    </td>
                  )}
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
