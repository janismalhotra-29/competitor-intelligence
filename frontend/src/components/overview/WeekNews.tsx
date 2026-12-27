import { ArrowRight, TrendDown, TrendUp } from '@phosphor-icons/react';
import { Impact } from '@/components/ui/Impact';
import type { ChangeEntry } from '@/lib/changes';
import { describeChange, domainOf, timeAgo } from '@/lib/format';
import { plainChange } from '@/lib/plainChange';
import type { PriceRecord } from '@/types';

interface WeekNewsProps {
  title: string;
  entries: ChangeEntry[];
  priceHistoryMap: Record<string, PriceRecord[]>;
  onOpen: (competitorId: string, changeId: string) => void;
}

const MOST = 4;

/** The answer to "what is going on?", before any chart. */
export function WeekNews({ title, entries, priceHistoryMap, onOpen }: WeekNewsProps) {
  return (
    <section className="news" aria-labelledby="news-title">
      <h2 id="news-title">{title}</h2>
      <ul>
        {entries.slice(0, MOST).map(({ competitor, change }) => {
          const { kind, did, prices } = plainChange(change, priceHistoryMap[competitor.id]);
          return (
            <li key={change.id}>
              <div>
                <h3>
                  {domainOf(competitor.url)} {did}
                </h3>
                {prices && (
                  <p className="news-price">
                    {prices.from} <ArrowRight size={22} weight="bold" aria-label="to" /> {prices.to}
                    {kind === 'up' ? <TrendUp size={26} weight="bold" aria-hidden="true" /> : <TrendDown size={26} weight="bold" aria-hidden="true" />}
                  </p>
                )}
                <p>{describeChange(change)}</p>
                <p className="news-meta">
                  <Impact level={change.aiSummary?.significance} />
                  <span>{timeAgo(change.detectedAt)}</span>
                </p>
              </div>
              <button type="button" className="btn" onClick={() => onOpen(competitor.id, change.id)}>
                See what changed
              </button>
            </li>
          );
        })}
      </ul>
      {entries.length > MOST && (
        <a className="link-btn" href="#changes">
          See all changes
        </a>
      )}
    </section>
  );
}
