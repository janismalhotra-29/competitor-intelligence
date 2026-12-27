'use client';

import React, { useState } from 'react';
import { competitorHref } from '@/hooks/useView';
import { dayKey, domainOf } from '@/lib/format';
import type { Change, Competitor, Snapshot } from '@/types';

const DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const RANK: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };
const LEVELS = ['low', 'low', 'medium', 'high'];
const LEGEND = [
  ['high', 'Big change'],
  ['medium', 'Medium'],
  ['low', 'Small'],
  ['same', 'No change'],
  ['failed', 'Check failed'],
];

interface ActivityMapProps {
  competitors: Competitor[];
  snapshotsMap: Record<string, Snapshot[]>;
  changesMap: Record<string, Change[]>;
  onOpen: (competitorId: string, changeId: string) => void;
  /** Off on a competitor's own page, where the name is already the title */
  showNames?: boolean;
}

const rankOf = (change: Change) => RANK[change.aiSummary?.significance ?? ''] ?? 0;

/** One column per day. A taller, stronger bar means a bigger change. */
export function ActivityMap({ competitors, snapshotsMap, changesMap, onOpen, showNames = true }: ActivityMapProps) {
  const [today] = useState(() => Date.now());
  const days = Array.from({ length: DAYS }, (_, i) => new Date(today - (DAYS - 1 - i) * DAY_MS));
  const label = (day: Date) => day.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  return (
    <div className={showNames ? 'activity' : 'activity activity-single'}>
      {competitors.map((competitor) => {
        const domain = domainOf(competitor.url);
        const checks = new Map<string, Snapshot>();
        // Newest first, so keep the first one seen for each day
        for (const s of snapshotsMap[competitor.id] ?? []) if (!checks.has(dayKey(s.capturedAt))) checks.set(dayKey(s.capturedAt), s);
        const biggest = new Map<string, Change>();
        for (const c of changesMap[competitor.id] ?? []) {
          const current = biggest.get(dayKey(c.detectedAt));
          if (c.hasChanges && (!current || rankOf(c) > rankOf(current))) biggest.set(dayKey(c.detectedAt), c);
        }

        return (
          <div className="activity-row" key={competitor.id}>
            {showNames && (
              <a className="activity-name" href={competitorHref(competitor.id)}>
                {domain}
              </a>
            )}
            <div className="activity-days" role="group" aria-label={`${domain}, last ${DAYS} days`}>
              {days.map((day) => {
                const key = dayKey(day);
                const change = biggest.get(key);
                const check = checks.get(key);
                if (change) {
                  const level = LEVELS[rankOf(change)];
                  const text = `${label(day)}: ${{ high: 'big', medium: 'medium', low: 'small' }[level] ?? level} change`;
                  return (
                    <button key={key} type="button" className="day-cell" data-tip={text} aria-label={`${text}. Open it.`} onClick={() => onOpen(competitor.id, change.id)}>
                      <span className={`bar bar-${level}`} />
                    </button>
                  );
                }
                const state = !check ? 'none' : check.status === 'SUCCESS' ? 'same' : 'failed';
                const text = { none: 'not checked', same: 'no change', failed: 'check failed' }[state];
                return (
                  <span key={key} className="day-cell" data-tip={`${label(day)}: ${text}`}>
                    <span className={`bar bar-${state}`} />
                  </span>
                );
              })}
            </div>
          </div>
        );
      })}
      <div className="activity-axis" aria-hidden="true">
        {days.map((day, i) => (
          <span key={i}>{i === DAYS - 1 ? 'Today' : (DAYS - 1 - i) % 7 === 0 ? label(day) : ''}</span>
        ))}
      </div>
      <p className="legend">
        {LEGEND.map(([state, text]) => (
          <span key={state}>
            <span className={`bar bar-${state}`} />
            {text}
          </span>
        ))}
      </p>
    </div>
  );
}
