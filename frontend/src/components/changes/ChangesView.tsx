'use client';

import React, { useState } from 'react';
import { DownloadSimple, Eye } from '@phosphor-icons/react';
import { ChangeList } from './ChangeList';
import { ActivityStage } from '@/components/insights/ActivityStage';
import { Segmented } from '@/components/ui/Segmented';
import { changesToCsv, filterChanges, listChanges, type ImpactFilter } from '@/lib/changes';
import { domainOf, downloadText, plural } from '@/lib/format';
import type { Change, Competitor, Snapshot } from '@/types';

interface ChangesViewProps {
  competitors: Competitor[];
  snapshotsMap: Record<string, Snapshot[]>;
  changesMap: Record<string, Change[]>;
  onOpen: (competitorId: string, changeId: string) => void;
  onOpenWatchWords: () => void;
}

export function ChangesView({ competitors, snapshotsMap, changesMap, onOpen, onOpenWatchWords }: ChangesViewProps) {
  const [competitorId, setCompetitorId] = useState('all');
  const [now] = useState(() => Date.now());
  const [search, setSearch] = useState('');
  const [impact, setImpact] = useState<ImpactFilter>('ALL');

  const all = listChanges(competitors, changesMap);
  const shown = filterChanges(
    all.filter(({ competitor }) => competitorId === 'all' || competitor.id === competitorId),
    search,
    impact,
  );

  const clear = () => {
    setCompetitorId('all');
    setSearch('');
    setImpact('ALL');
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Changes</h1>
          <p className="lede">Everything that is new on your competitors&apos; websites, newest first.</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn" onClick={onOpenWatchWords}>
            <Eye size={18} />
            Watch words
          </button>
          <button
            type="button"
            className="btn"
            disabled={shown.length === 0}
            // The mark in front tells Excel that the text is UTF-8
            onClick={() => downloadText(`changes-${new Date().toISOString().slice(0, 10)}.csv`, `\uFEFF${changesToCsv(shown)}`, 'text/csv')}
          >
            <DownloadSimple size={18} />
            Download CSV
          </button>
        </div>
      </div>

      {all.length > 0 && <ActivityStage competitors={competitors} snapshotsMap={snapshotsMap} changesMap={changesMap} now={now} onOpen={onOpen} />}

      {all.length > 0 && (
        <div className="filters">
          <input type="search" aria-label="Search changes" placeholder="Search the changes" value={search} onChange={(e) => setSearch(e.target.value)} />
          {competitors.length > 1 && (
            <select aria-label="Competitor" value={competitorId} onChange={(e) => setCompetitorId(e.target.value)}>
              <option value="all">All competitors</option>
              {competitors.map((c) => (
                <option key={c.id} value={c.id}>
                  {domainOf(c.url)}
                </option>
              ))}
            </select>
          )}
          <Segmented
            label="Size of the change"
            value={impact}
            onChange={setImpact}
            options={[
              { value: 'ALL', label: 'Any size' },
              { value: 'HIGH', label: 'Big' },
              { value: 'MEDIUM', label: 'Medium' },
              { value: 'LOW', label: 'Small' },
            ]}
          />
          <p className="muted" role="status">
            {shown.length === all.length ? plural(all.length, 'change') : `${shown.length} of ${plural(all.length, 'change')}`}
          </p>
        </div>
      )}

      {all.length > 0 && shown.length === 0 ? (
        <p className="empty">
          No change matches.{' '}
          <button type="button" className="link-btn" onClick={clear}>
            Show all changes
          </button>
        </p>
      ) : (
        <ChangeList entries={shown} onOpen={onOpen} />
      )}
    </>
  );
}
