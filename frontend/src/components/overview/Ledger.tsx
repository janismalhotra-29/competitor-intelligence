import type React from 'react';
import { ArrowClockwise } from '@phosphor-icons/react';
import { Sparkbars } from '@/components/insights/Sparkbars';
import { Screenshot, latestScreenshot } from '@/components/ui/Screenshot';
import { competitorHref } from '@/hooks/useView';
import { domainOf, timeAgo } from '@/lib/format';
import { WEEK_MS, competitorColors, entryPrice, formatMoney } from '@/lib/insights';
import type { Change, Competitor, PricingPlan, Snapshot } from '@/types';

interface LedgerProps {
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
  if (latest && now - new Date(latest.detectedAt).getTime() < WEEK_MS) {
    return <span className="status-changed">Changed {timeAgo(latest.detectedAt)}</span>;
  }
  return <span className="muted">No recent changes</span>;
}

export function Ledger({ competitors, snapshotsMap, changesMap, pricingMap, collectingMap, now, onCheck }: LedgerProps) {
  const colors = competitorColors(competitors);

  return (
    <table className="ledger">
      <thead>
        <tr>
          <th scope="col">Company</th>
          <th scope="col">Starts at</th>
          <th scope="col">Plans</th>
          <th scope="col">Last 12 weeks</th>
          <th scope="col" className="num">
            Last check
          </th>
        </tr>
      </thead>
      <tbody>
        {competitors.map((competitor) => {
          const domain = domainOf(competitor.url);
          const snapshots = snapshotsMap[competitor.id] ?? [];
          const changes = changesMap[competitor.id] ?? [];
          const plans = pricingMap[competitor.id] ?? [];
          const cheapest = entryPrice(plans);
          const checking = !!collectingMap[competitor.id];

          return (
            <tr key={competitor.id} style={{ '--own': colors[competitor.id] } as React.CSSProperties}>
              <td>
                <div className="ledger-who">
                  <Screenshot snapshot={latestScreenshot(snapshots)} alt="" />
                  <div>
                    <a className="ledger-name" href={competitorHref(competitor.id)}>
                      <i aria-hidden="true" />
                      {domain}
                    </a>
                    <Status snapshots={snapshots} changes={changes} now={now} />
                  </div>
                </div>
              </td>
              <td className="ledger-price" data-label="Starts at">
                {cheapest ? <b>{formatMoney(cheapest)}</b> : <span className="muted">Not found</span>}
              </td>
              <td className="ledger-price" data-label="Plans">
                {plans.length === 0 ? <span className="muted">Not found</span> : plans.map((plan) => plan.name).join(', ')}
              </td>
              <td>
                <Sparkbars changes={changes} color={colors[competitor.id]} now={now} />
              </td>
              <td className="num">
                <button type="button" className="btn btn-small" disabled={checking} aria-label={`Check ${domain} now`} onClick={() => onCheck(competitor.id)}>
                  <ArrowClockwise size={16} className={checking ? 'spin' : undefined} />
                  {checking ? 'Checking…' : 'Check now'}
                </button>
                <br />
                <span className="muted">{snapshots[0] ? timeAgo(snapshots[0].capturedAt) : `Added ${timeAgo(competitor.createdAt)}`}</span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
