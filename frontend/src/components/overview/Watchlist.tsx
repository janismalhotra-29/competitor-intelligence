'use client';

import React, { useState } from 'react';
import { ArrowClockwise, ArrowSquareOut, DownloadSimple, Trash } from '@phosphor-icons/react';
import { toast } from '@xenon-kit/web';
import { Dialog } from '@/components/ui/Dialog';
import { CheckStrip } from './CheckStrip';
import { domainOf, plural, timeAgo } from '@/lib/format';
import type { Change, Competitor, PricingPlan, Snapshot } from '@/types';

interface WatchlistProps {
  competitors: Competitor[];
  snapshotsMap: Record<string, Snapshot[]>;
  changesMap: Record<string, Change[]>;
  pricingMap: Record<string, PricingPlan[]>;
  collectingMap: Record<string, boolean>;
  onOpenChange: (competitorId: string, changeId: string) => void;
  onCheck: (id: string) => void;
  onDownload: (id: string, url: string) => void;
  onRemove: (id: string) => void;
}

export function Watchlist({
  competitors,
  snapshotsMap,
  changesMap,
  pricingMap,
  collectingMap,
  onOpenChange,
  onCheck,
  onDownload,
  onRemove,
}: WatchlistProps) {
  const [removing, setRemoving] = useState<Competitor | null>(null);

  return (
    <section aria-labelledby="watchlist-title">
      <div className="section-head">
        <h2 id="watchlist-title">{plural(competitors.length, 'competitor')}</h2>
        <p className="legend">
          <span className="tick-same" /> No change
          <span className="tick-changed" /> Changed
          <span className="tick-failed" /> Check failed
        </p>
      </div>

      <ul className="watchlist">
        {competitors.map((competitor) => {
          const domain = domainOf(competitor.url);
          const snapshots = snapshotsMap[competitor.id] ?? [];
          const plans = pricingMap[competitor.id] ?? [];
          const checking = !!collectingMap[competitor.id];

          return (
            <li key={competitor.id}>
              <div className="watch-name">
                <a href={competitor.url} target="_blank" rel="noreferrer">
                  {domain}
                  <ArrowSquareOut size={15} aria-label="(opens in a new tab)" />
                </a>
                <span className="muted">{snapshots[0] ? `Checked ${timeAgo(snapshots[0].capturedAt)}` : `Added ${timeAgo(competitor.createdAt)}`}</span>
              </div>

              <CheckStrip domain={domain} snapshots={snapshots} changes={changesMap[competitor.id] ?? []} onOpen={(changeId) => onOpenChange(competitor.id, changeId)} />

              <div className="watch-prices">
                {plans.length === 0 ? (
                  <span className="muted">No prices found</span>
                ) : (
                  plans.slice(0, 3).map((plan) => (
                    <span key={plan.id}>
                      {plan.name} <b>{plan.price}</b>
                    </span>
                  ))
                )}
              </div>

              <div className="watch-actions">
                <button
                  type="button"
                  className="btn"
                  disabled={checking}
                  aria-label={`Check ${domain} now`}
                  onClick={() => {
                    onCheck(competitor.id);
                    toast.info(`Checking ${domain}`, { description: 'The result appears here in a few seconds.' });
                  }}
                >
                  <ArrowClockwise size={17} />
                  {checking ? 'Checking…' : 'Check now'}
                </button>
                <button type="button" className="icon-btn" onClick={() => onDownload(competitor.id, competitor.url)} aria-label={`Download report for ${domain}`} title="Download report">
                  <DownloadSimple size={19} />
                </button>
                <button type="button" className="icon-btn" onClick={() => setRemoving(competitor)} aria-label={`Remove ${domain}`} title="Remove">
                  <Trash size={19} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {removing && (
        <Dialog
          title={`Remove ${domainOf(removing.url)}?`}
          size="sm"
          onClose={() => setRemoving(null)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setRemoving(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onRemove(removing.id);
                  setRemoving(null);
                }}
              >
                Remove
              </button>
            </>
          }
        >
          <p>Its snapshots, changes, prices and alerts will be deleted. This can&apos;t be undone.</p>
        </Dialog>
      )}
    </section>
  );
}
