import React from 'react';
import { X } from '@phosphor-icons/react';
import { Sparkbars } from '@/components/insights/Sparkbars';
import { competitorHref } from '@/hooks/useView';
import { describeChange } from '@/lib/format';
import { formatMoney } from '@/lib/insights';
import { CountUp } from './CountUp';
import type { Card } from './cards';

interface CardDetailProps {
  card: Card;
  now: number;
  onOpen: () => void;
  onBack: () => void;
}

/** What is known about one competitor, beside its card. */
export function CardDetail({ card, now, onOpen, onBack }: CardDetailProps) {
  return (
    <section className="detail" aria-label={card.row.domain}>
      <h2 style={{ '--own': card.row.color, '--letters': card.row.domain.length } as React.CSSProperties}>{card.row.domain}</h2>
      <p className="detail-says">{card.caption}</p>
      {card.kind === 'change' && card.row.latest && <p>{describeChange(card.row.latest)}</p>}
      <dl>
        <div>
          <dd>
            <CountUp value={card.row.count} />
          </dd>
          <dt>{card.row.count === 1 ? 'change' : 'changes'} in 30 days</dt>
        </div>
        <div>
          <dd>{card.row.price ? <b>{formatMoney(card.row.price)}</b> : <b>None</b>}</dd>
          <dt>{card.row.price ? 'a month to start' : 'price found yet'}</dt>
        </div>
        <div>
          <dd>
            <CountUp value={card.row.checks} />
          </dd>
          <dt>{card.row.checks === 1 ? 'check' : 'checks'} so far</dt>
        </div>
      </dl>
      <Sparkbars changes={card.row.changes} color={card.row.color} now={now} />
      <div className="detail-actions">
        <a className="btn btn-primary" href={competitorHref(card.row.id)} onClick={onOpen}>
          See everything about it
        </a>
        <button type="button" className="btn" onClick={onBack}>
          <X size={18} />
          Back to the wheel
        </button>
      </div>
    </section>
  );
}
