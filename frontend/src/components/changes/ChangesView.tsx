'use client';

import React, { useState } from 'react';
import { ChangeList } from './ChangeList';
import { domainOf } from '@/lib/format';
import type { Change, Competitor } from '@/types';

interface ChangesViewProps {
  competitors: Competitor[];
  changesMap: Record<string, Change[]>;
  onOpen: (competitorId: string, changeId: string) => void;
}

export function ChangesView({ competitors, changesMap, onOpen }: ChangesViewProps) {
  const [competitorId, setCompetitorId] = useState('all');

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
      <ChangeList competitors={competitors.filter((c) => competitorId === 'all' || c.id === competitorId)} changesMap={changesMap} onOpen={onOpen} />
    </>
  );
}
