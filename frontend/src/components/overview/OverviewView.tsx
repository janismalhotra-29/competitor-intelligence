'use client';

import React, { useState } from 'react';
import { ArrowClockwise, CardsThree, Plus } from '@phosphor-icons/react';
import { AddCompetitor } from './AddCompetitor';
import { Ledger } from './Ledger';
import { HowItWorks } from './HowItWorks';
import { LatestChange } from './LatestChange';
import { WeekNews } from './WeekNews';
import { ActivityStage } from '@/components/insights/ActivityStage';
import { MostActive } from '@/components/insights/MostActive';
import { PriceTrend } from '@/components/insights/PriceTrend';
import { listChanges } from '@/lib/changes';
import { plural, timeAgo } from '@/lib/format';
import type { OwnCompany } from '@/types';
import type { useCompetitors } from '@/hooks/useCompetitors';

type Data = ReturnType<typeof useCompetitors>;

interface OverviewViewProps {
  queries: Data['queries'];
  collectingMap: Data['mutations']['collectingMap'];
  adding: boolean;
  company: OwnCompany | null;
  /** Set while "Check all" is running */
  progress: { done: number; total: number } | null;
  onAdd: (url: string) => Promise<void>;
  onOpenAdd: () => void;
  onCheck: (id: string) => void;
  onCheckAll: () => void;
  onOpenChange: (competitorId: string, changeId: string) => void;
  onOpenIntro: () => void;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function OverviewView({ queries, collectingMap, adding, company, progress, onAdd, onOpenAdd, onCheck, onCheckAll, onOpenChange, onOpenIntro }: OverviewViewProps) {
  const { competitors, snapshotsMap, changesMap, pricingMap, priceHistoryMap } = queries;
  // Fixed when the page opens; the lists themselves refresh every 15 seconds
  const [now] = useState(() => Date.now());

  if (competitors.length === 0) {
    return (
      <div className="empty-start">
        <h1>Add the first page to watch</h1>
        <p>
          Paste a competitor&apos;s homepage or pricing page. It is checked every night, and you see exactly which words, prices and visuals
          changed.
        </p>
        <AddCompetitor onAdd={onAdd} adding={adding} />
      </div>
    );
  }

  const changes = listChanges(competitors, changesMap);
  const thisWeek = changes.filter(({ change }) => now - new Date(change.detectedAt).getTime() < WEEK_MS);
  const changedCompetitors = new Set(thisWeek.map(({ competitor }) => competitor.id)).size;
  const lastCheck = competitors
    .map((c) => snapshotsMap[c.id]?.[0]?.capturedAt)
    .filter((date) => date !== undefined)
    .sort()
    .at(-1);
  const latest = changes[0];

  return (
    <>
      <div className="desk tone">
        <div className="page-head">
          <div>
            <h1>
              {thisWeek.length > 0
                ? `${changedCompetitors} of ${plural(competitors.length, 'competitor')} changed their website this week`
                : 'No competitor changed its website this week'}
            </h1>
            <p className="lede">
              We check their websites every night{lastCheck ? `. The last check was ${timeAgo(lastCheck)}` : ''}.
            </p>
          </div>
          <div className="page-actions">
            <button type="button" className="btn" onClick={onOpenIntro}>
              <CardsThree size={18} />
              Wheel view
            </button>
            <button type="button" className="btn" disabled={progress !== null} onClick={onCheckAll}>
              <ArrowClockwise size={18} className={progress ? 'spin' : undefined} />
              {progress ? `Checking ${progress.done + 1} of ${progress.total}…` : 'Check all now'}
            </button>
            <button type="button" className="btn btn-primary" onClick={onOpenAdd}>
              <Plus size={18} weight="bold" />
              Add competitor
            </button>
          </div>
        </div>

        <HowItWorks />

        {latest && (
          <WeekNews
            title={thisWeek.length > 0 ? 'What happened this week' : 'What happened last'}
            entries={thisWeek.length > 0 ? thisWeek : changes.slice(0, 3)}
            priceHistoryMap={priceHistoryMap}
            onOpen={onOpenChange}
          />
        )}
      </div>

      {latest && (
        <LatestChange
          competitor={latest.competitor}
          change={latest.change}
          snapshots={snapshotsMap[latest.competitor.id] ?? []}
          onOpen={() => onOpenChange(latest.competitor.id, latest.change.id)}
        />
      )}

      <div className="duo">
        <PriceTrend competitors={competitors} priceHistoryMap={priceHistoryMap} now={now} company={company} />
        <MostActive competitors={competitors} changesMap={changesMap} now={now} />
      </div>

      <ActivityStage competitors={competitors} snapshotsMap={snapshotsMap} changesMap={changesMap} now={now} onOpen={onOpenChange} />

      <section className="block" aria-labelledby="competitors-title">
        <h2 id="competitors-title">All your competitors</h2>
        <Ledger
          competitors={competitors}
          snapshotsMap={snapshotsMap}
          changesMap={changesMap}
          pricingMap={pricingMap}
          collectingMap={collectingMap}
          now={now}
          onCheck={onCheck}
        />
      </section>
    </>
  );
}
