import type React from 'react';
import { ArrowClockwise } from '@phosphor-icons/react';
import { Screenshot, latestScreenshot } from '@/components/ui/Screenshot';
import { competitorHref } from '@/hooks/useView';
import { Sparkbars } from '@/components/insights/Sparkbars';
import { domainOf, timeAgo } from '@/lib/format';
import { competitorColors } from '@/lib/insights';
import type { Change, Competitor, PricingPlan, Snapshot } from '@/types';

const RECENT_MS = 7 * 24 * 60 * 60 * 1000;

interface CompetitorCardsProps {
  competitors: Competitor[];
  snapshotsMap: Record<string, Snapshot[]>;
  changesMap: Record<string, Change[]>;
  pricingMap: Record<string, PricingPlan[]>;
  collectingMap: Record<string, boolean>;
  now: number;
  onCheck: (id: string) => void;
}

function Status({ snapshots, changes, now }: { snapshots: Snapshot[]; changes: Change[]; now: number }) {
  const latest = changes.find((c) => c.hasChanges);
  if (snapshots.length === 0) return <span className="muted">Not checked yet</span>;
  if (snapshots[0].status !== 'SUCCESS') return <span className="status-failed">Last check failed</span>;
  if (latest && now - new Date(latest.detectedAt).getTime() < RECENT_MS) {
    return <span className="status-changed">Changed {timeAgo(latest.detectedAt)}</span>;
  }
  return <span className="muted">No recent changes</span>;
}

export function CompetitorCards({ competitors, snapshotsMap, changesMap, pricingMap, collectingMap, now, onCheck }: CompetitorCardsProps) {
  const colors = competitorColors(competitors);

  return (
    <ul className="cards">
      {competitors.map((competitor) => {
        const domain = domainOf(competitor.url);
        const snapshots = snapshotsMap[competitor.id] ?? [];
        const plans = pricingMap[competitor.id] ?? [];
        const checking = !!collectingMap[competitor.id];

        return (
          <li key={competitor.id} className="card" style={{ '--own': colors[competitor.id].css } as React.CSSProperties}>
            <Screenshot snapshot={latestScreenshot(snapshots)} alt="" />
            <div className="card-body">
              <h3>
                {/* Stretched over the card in CSS, so the whole card is clickable */}
                <a href={competitorHref(competitor.id)}>{domain}</a>
              </h3>
              <Status snapshots={snapshots} changes={changesMap[competitor.id] ?? []} now={now} />
              <p className="card-prices">
                {plans.length === 0
                  ? 'No prices found'
                  : plans.slice(0, 3).map((plan) => (
                      <span key={plan.id}>
                        {plan.name} <b>{plan.price}</b>
                      </span>
                    ))}
              </p>
              <Sparkbars changes={changesMap[competitor.id] ?? []} color={colors[competitor.id].css} now={now} />
            </div>
            <div className="card-foot">
              <span className="muted">{snapshots[0] ? `Checked ${timeAgo(snapshots[0].capturedAt)}` : `Added ${timeAgo(competitor.createdAt)}`}</span>
              <button type="button" className="btn btn-small" disabled={checking} aria-label={`Check ${domain} now`} onClick={() => onCheck(competitor.id)}>
                <ArrowClockwise size={16} className={checking ? 'spin' : undefined} />
                {checking ? 'Checking…' : 'Check now'}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
