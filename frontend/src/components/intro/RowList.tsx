import React from 'react';
import { Sparkbars } from '@/components/insights/Sparkbars';
import { competitorHref } from '@/hooks/useView';
import { describeChange, timeAgo } from '@/lib/format';
import { formatMoney } from '@/lib/insights';
import type { Row } from './cards';

interface RowListProps {
  rows: Row[];
  now: number;
  onOpen: () => void;
}

/** Everyone at once. Also what people see without 3D. */
export function RowList({ rows, now, onOpen }: RowListProps) {
  return (
    <ul className="pop-list">
      {rows.map((row, i) => (
        <li key={row.id} style={{ '--own': row.color, '--order': i } as React.CSSProperties}>
          <a className="pop-card" href={competitorHref(row.id)} onClick={onOpen}>
            <span className="pop-name">
              <b>{row.domain}</b>
              <span>{row.news ? row.news.did : 'no changes yet'}</span>
            </span>
            <span className="pop-latest">
              {row.latest ? `${describeChange(row.latest)} (${timeAgo(row.latest.detectedAt)})` : 'Nothing has changed so far.'}
            </span>
            <Sparkbars changes={row.changes} color={row.color} now={now} />
            <span className="pop-price">
              <b>{row.price ? formatMoney(row.price) : 'No price'}</b>
              <span>{row.price ? 'a month' : 'saved yet'}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
