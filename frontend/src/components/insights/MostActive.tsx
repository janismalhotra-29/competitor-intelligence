import { competitorHref } from '@/hooks/useView';
import { domainOf, plural } from '@/lib/format';
import { DAY_MS, changesBetween, competitorColors } from '@/lib/insights';
import type { Change, Competitor } from '@/types';

const DAYS = 30;

interface MostActiveProps {
  competitors: Competitor[];
  changesMap: Record<string, Change[]>;
  now: number;
}

function comparison(current: number, before: number): string {
  if (current === before) return 'Same as the month before';
  return `${Math.abs(current - before)} ${current > before ? 'more' : 'fewer'} than the month before`;
}

export function MostActive({ competitors, changesMap, now }: MostActiveProps) {
  const colors = competitorColors(competitors);
  const rows = competitors
    .map((c) => {
      const changes = changesMap[c.id] ?? [];
      return {
        id: c.id,
        name: domainOf(c.url),
        current: changesBetween(changes, now - DAYS * DAY_MS, Infinity).length,
        before: changesBetween(changes, now - 2 * DAYS * DAY_MS, now - DAYS * DAY_MS).length,
      };
    })
    .sort((a, b) => b.current - a.current);
  const most = Math.max(1, ...rows.map((r) => r.current));

  return (
    <section className="panel" aria-labelledby="active-title">
      <h2 id="active-title">Who changes most often</h2>
      <p className="muted">Number of changes in the last {DAYS} days</p>
      <ol className="race">
        {rows.map((row, i) => (
          <li key={row.id}>
            <a href={competitorHref(row.id)}>{row.name}</a>
            <b>{row.current}</b>
            <span className="race-track" aria-hidden="true">
              <span style={{ width: `${(row.current / most) * 100}%`, background: colors[row.id], animationDelay: `${i * 0.08}s` }} />
            </span>
            <span className="muted" title={`${plural(row.before, 'change')} the month before`}>
              {comparison(row.current, row.before)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
