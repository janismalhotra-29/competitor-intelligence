'use client';

import React, { useState } from 'react';
import { Impact } from '@/components/ui/Impact';
import { describeChange, domainOf, formatDay } from '@/lib/format';
import type { Change, Competitor } from '@/types';

interface ChangesViewProps {
  competitors: Competitor[];
  changesMap: Record<string, Change[]>;
  onOpen: (competitorId: string, changeId: string) => void;
}

export function ChangesView({ competitors, changesMap, onOpen }: ChangesViewProps) {
  const [competitorId, setCompetitorId] = useState('all');

  const entries = competitors
    .filter((c) => competitorId === 'all' || c.id === competitorId)
    .flatMap((competitor) => (changesMap[competitor.id] ?? []).filter((c) => c.hasChanges).map((change) => ({ competitor, change })))
    .sort((a, b) => b.change.detectedAt.localeCompare(a.change.detectedAt));

  const days = new Map<string, typeof entries>();
  for (const entry of entries) {
    const day = formatDay(entry.change.detectedAt);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }

  return (
    <>
      <div className="page-head">
        <h1>Changes</h1>
        {competitors.length > 1 && (
          <label className="filter">
            Show
            <select value={competitorId} onChange={(e) => setCompetitorId(e.target.value)}>
              <option value="all">All competitors</option>
              {competitors.map((c) => (
                <option key={c.id} value={c.id}>
                  {domainOf(c.url)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {entries.length === 0 ? (
        <p className="empty">No changes found yet. The first check saves a starting point, and later checks are compared with it.</p>
      ) : (
        Array.from(days, ([day, items]) => (
          <section key={day} className="day">
            <h2>{day}</h2>
            <ul>
              {items.map(({ competitor, change }) => (
                <li key={change.id}>
                  <div className="day-what">
                    <h3>
                      {domainOf(competitor.url)}
                      <Impact level={change.aiSummary?.significance} />
                    </h3>
                    <p>{describeChange(change)}</p>
                  </div>
                  <button type="button" className="btn" onClick={() => onOpen(competitor.id, change.id)}>
                    See what changed
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
