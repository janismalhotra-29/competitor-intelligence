'use client';

import React from 'react';
import { AddCompetitor } from './AddCompetitor';
import { LatestChange } from './LatestChange';
import { Watchlist } from './Watchlist';
import { plural } from '@/lib/format';
import type { useCompetitors } from '@/hooks/useCompetitors';

type OverviewViewProps = Pick<ReturnType<typeof useCompetitors>, 'queries' | 'mutations'>;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function OverviewView({ queries, mutations }: OverviewViewProps) {
  const { competitors, snapshotsMap, changesMap, pricingMap } = queries;
  // Fixed when the page opens; the lists themselves refresh every 15 seconds
  const [weekAgo] = React.useState(() => Date.now() - WEEK_MS);

  const changes = competitors
    .flatMap((competitor) => (changesMap[competitor.id] ?? []).filter((c) => c.hasChanges).map((change) => ({ competitor, change })))
    .sort((a, b) => b.change.detectedAt.localeCompare(a.change.detectedAt));
  const thisWeek = changes.filter(({ change }) => new Date(change.detectedAt).getTime() >= weekAgo).length;
  const latest = changes[0];

  if (competitors.length === 0) {
    return (
      <div className="empty-start">
        <h1>Add the first page to watch</h1>
        <p>
          Paste a competitor&apos;s homepage or pricing page. It is checked every night, and you see exactly which words, prices and visuals
          changed.
        </p>
        <AddCompetitor onAdd={mutations.addCompetitorMutation} adding={mutations.adding} />
      </div>
    );
  }

  return (
    <>
      <div className="overview-head">
        <h1>{thisWeek > 0 ? `${plural(thisWeek, 'change')} in the last 7 days` : 'No changes in the last 7 days'}</h1>
        <AddCompetitor onAdd={mutations.addCompetitorMutation} adding={mutations.adding} />
      </div>
      {latest && (
        <LatestChange competitor={latest.competitor} change={latest.change} onOpen={() => queries.loadChangeDiff(latest.competitor.id, latest.change.id)} />
      )}
      <Watchlist
        competitors={competitors}
        snapshotsMap={snapshotsMap}
        changesMap={changesMap}
        pricingMap={pricingMap}
        collectingMap={mutations.collectingMap}
        onOpenChange={queries.loadChangeDiff}
        onCheck={mutations.triggerCollectionMutation}
        onDownload={queries.downloadReport}
        onRemove={mutations.deleteCompetitorMutation}
      />
    </>
  );
}
