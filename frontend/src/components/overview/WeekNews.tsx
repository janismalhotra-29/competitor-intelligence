import { ArrowRight } from '@phosphor-icons/react';
import type { ChangeEntry } from '@/lib/changes';
import { describeChange, domainOf, timeAgo } from '@/lib/format';
import { competitorColors } from '@/lib/insights';
import { plainChange } from '@/lib/plainChange';
import type { Competitor, PriceRecord } from '@/types';

interface WeekNewsProps {
  title: string;
  entries: ChangeEntry[];
  /** All of them, because the colors depend on it */
  competitors: Competitor[];
  priceHistoryMap: Record<string, PriceRecord[]>;
  onOpen: (competitorId: string, changeId: string) => void;
}

const MOST = 4;

/** The newest changes as cards in the color of each company, like the ones on the opening screen. */
export function WeekNews({ title, entries, competitors, priceHistoryMap, onOpen }: WeekNewsProps) {
  const colors = competitorColors(competitors);

  return (
    <section className="news" aria-labelledby="news-title">
      <div className="news-head">
        <h2 id="news-title">{title}</h2>
        {entries.length > MOST && (
          <a className="link-btn" href="#changes">
            See all changes
          </a>
        )}
      </div>
      <ul>
        {entries.slice(0, MOST).map(({ competitor, change }) => {
          const { did, prices } = plainChange(change, priceHistoryMap[competitor.id]);
          return (
            <li key={change.id} className={prices && 'is-price'}>
              <button type="button" style={{ '--own': colors[competitor.id] } as React.CSSProperties} onClick={() => onOpen(competitor.id, change.id)}>
                <span className="news-who">
                  <b>{domainOf(competitor.url)}</b> {did}
                </span>
                {prices && (
                  <span className="news-price">
                    {prices.from} <ArrowRight size={26} weight="bold" aria-label="to" /> {prices.to}
                  </span>
                )}
                <span className={prices ? 'news-text' : 'news-text news-only'}>{describeChange(change)}</span>
                <span className="news-foot">
                  <span>{timeAgo(change.detectedAt)}</span>
                  <span>See what changed</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
