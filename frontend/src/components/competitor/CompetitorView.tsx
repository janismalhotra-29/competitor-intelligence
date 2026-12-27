'use client';

import React, { useState } from 'react';
import { ArrowClockwise, ArrowSquareOut, CaretLeft, DownloadSimple, Trash } from '@phosphor-icons/react';
import { listChanges } from '@/lib/changes';
import { ChangeList } from '@/components/changes/ChangeList';
import { ActivityMap } from '@/components/overview/ActivityMap';
import { Dialog } from '@/components/ui/Dialog';
import { Screenshot, latestScreenshot } from '@/components/ui/Screenshot';
import { domainOf, formatDateTime, formatPeriod, parseFeatures, timeAgo } from '@/lib/format';
import type { Change, Competitor, PricingPlan, Snapshot } from '@/types';

interface CompetitorViewProps {
  competitor: Competitor;
  snapshots: Snapshot[];
  changes: Change[];
  plans: PricingPlan[];
  checking: boolean;
  onCheck: () => void;
  onDownload: () => void;
  onRemove: () => void;
  onOpenChange: (competitorId: string, changeId: string) => void;
}

export function CompetitorView({ competitor, snapshots, changes, plans, checking, onCheck, onDownload, onRemove, onOpenChange }: CompetitorViewProps) {
  const [confirming, setConfirming] = useState(false);
  const domain = domainOf(competitor.url);
  const screenshot = latestScreenshot(snapshots);
  const pageTitle = snapshots.find((s) => s.pageTitle)?.pageTitle;

  return (
    <>
      <a href="#overview" className="back">
        <CaretLeft size={16} weight="bold" />
        All competitors
      </a>
      <div className="page-head">
        <div>
          <h1>{domain}</h1>
          <p className="lede">
            {pageTitle && `${pageTitle}. `}
            {snapshots[0] ? `Checked ${timeAgo(snapshots[0].capturedAt)}.` : 'Not checked yet.'}
          </p>
        </div>
        <div className="page-actions">
          <a className="btn" href={competitor.url} target="_blank" rel="noreferrer">
            <ArrowSquareOut size={18} />
            Visit site
          </a>
          <button type="button" className="btn" onClick={onDownload}>
            <DownloadSimple size={18} />
            Download report
          </button>
          <button type="button" className="btn btn-primary" disabled={checking} onClick={onCheck}>
            <ArrowClockwise size={18} className={checking ? 'spin' : undefined} />
            {checking ? 'Checking…' : 'Check now'}
          </button>
        </div>
      </div>

      <div className="profile">
        <figure>
          <Screenshot snapshot={screenshot} alt={`Latest screenshot of ${domain}`} />
          {screenshot && <figcaption className="muted">Saved {formatDateTime(screenshot.capturedAt)}</figcaption>}
        </figure>
        <section aria-labelledby="plans-title">
          <h2 id="plans-title">Plans and prices</h2>
          {plans.length === 0 ? (
            <p className="empty">No prices found on this page. Try watching their pricing page.</p>
          ) : (
            <ul className="plans">
              {plans.map((plan) => (
                <li key={plan.id}>
                  <span className="plan-name">{plan.name}</span>
                  <span className="plan-price">
                    <b>{plan.price}</b> <span className="muted">{formatPeriod(plan.period)}</span>
                  </span>
                  {parseFeatures(plan.features).length > 0 && <span className="muted plan-features">{parseFeatures(plan.features).join(', ')}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="block" aria-labelledby="activity-title">
        <h2 id="activity-title">Recent activity</h2>
        <ActivityMap
          competitors={[competitor]}
          snapshotsMap={{ [competitor.id]: snapshots }}
          changesMap={{ [competitor.id]: changes }}
          onOpen={onOpenChange}
          showNames={false}
        />
      </section>

      <section className="block" aria-labelledby="history-title">
        <h2 id="history-title">Change history</h2>
        <ChangeList entries={listChanges([competitor], { [competitor.id]: changes })} onOpen={onOpenChange} showNames={false} />
      </section>

      <button type="button" className="btn btn-danger" onClick={() => setConfirming(true)}>
        <Trash size={18} />
        Stop watching {domain}
      </button>

      {confirming && (
        <Dialog
          title={`Stop watching ${domain}?`}
          size="sm"
          onClose={() => setConfirming(false)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setConfirming(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-danger" onClick={onRemove}>
                Stop watching
              </button>
            </>
          }
        >
          <p>Its snapshots, changes, prices and alerts will be deleted. This can&apos;t be undone.</p>
        </Dialog>
      )}
    </>
  );
}
