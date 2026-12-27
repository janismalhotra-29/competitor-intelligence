'use client';

import React, { useMemo, useState } from 'react';
import { ActivityMap } from '@/components/overview/ActivityMap';
import { Segmented } from '@/components/ui/Segmented';
import { domainOf, plural } from '@/lib/format';
import { WEEK_MS, competitorColors, impactOf, weeklyActivity } from '@/lib/insights';
import type { Change, Competitor, Snapshot } from '@/types';
import { Bars3D } from './Bars3D';
import type { SceneData } from './barScene';

const WEEKS = 12;

interface ActivityStageProps {
  competitors: Competitor[];
  snapshotsMap: Record<string, Snapshot[]>;
  changesMap: Record<string, Change[]>;
  now: number;
  onOpen: (competitorId: string, changeId: string) => void;
}

export function ActivityStage({ competitors, snapshotsMap, changesMap, now, onOpen }: ActivityStageProps) {
  const [mode, setMode] = useState<'3d' | 'flat'>('3d');

  const data = useMemo<SceneData>(() => {
    const colors = competitorColors(competitors);
    const activity = competitors.map((c) => weeklyActivity(changesMap[c.id] ?? [], WEEKS, now));
    const tallest = Math.max(1, ...activity.flat().map((week) => week.score));
    const dayOf = (week: number) =>
      new Date(now - (WEEKS - 1 - week) * WEEK_MS).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

    return {
      rows: competitors.map((c) => ({ id: c.id, label: domainOf(c.url), color: colors[c.id] })),
      columns: Array.from({ length: WEEKS }, (_, week) => (week === WEEKS - 1 ? 'This week' : (WEEKS - 1 - week) % 4 === 0 ? dayOf(week) : '')),
      bars: activity.flatMap((weeks, row) =>
        weeks.map((week, col) => {
          const biggest = [...week.changes].sort((a, b) => impactOf(b) - impactOf(a))[0];
          return {
            row,
            col,
            value: week.score / tallest,
            title: domainOf(competitors[row].url),
            detail: `Week to ${dayOf(col)}: ${week.changes.length ? `${plural(week.changes.length, 'change')}. Click to open.` : 'no changes'}`,
            pick: biggest && { competitorId: competitors[row].id, changeId: biggest.id },
          };
        }),
      ),
    };
  }, [competitors, changesMap, now]);

  const isQuiet = data.bars.every((bar) => bar.value === 0);
  const flat = <ActivityMap competitors={competitors} snapshotsMap={snapshotsMap} changesMap={changesMap} onOpen={onOpen} />;

  return (
    <section className="stage" aria-labelledby="stage-title">
      <div className="stage-head">
        <div>
          <h2 id="stage-title">Who changes a lot, and when</h2>
          <p>{isQuiet ? 'Nothing has changed yet. Towers rise here as changes are found.' : mode === '3d' ? 'Each tower is one week of one company. A tall tower means big changes. Drag to turn it, or click a tower.' : 'Each bar is one day. Taller means a bigger change.'}</p>
        </div>
        <Segmented
          label="Chart style"
          value={mode}
          onChange={setMode}
          options={[
            { value: '3d', label: '3D' },
            { value: 'flat', label: 'Flat' },
          ]}
        />
      </div>
      {mode === '3d' ? (
        <Bars3D
          data={data}
          description={`3D chart of changes per week for ${plural(competitors.length, 'competitor')} over ${WEEKS} weeks. Choose Flat for a version you can use with a keyboard.`}
          onPick={(pick) => onOpen(pick.competitorId, pick.changeId)}
          fallback={flat}
        />
      ) : (
        flat
      )}
    </section>
  );
}
