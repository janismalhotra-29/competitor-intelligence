import { Impact } from '@/components/ui/Impact';
import { competitorHref } from '@/hooks/useView';
import type { ChangeEntry } from '@/lib/changes';
import { describeChange, domainOf, formatDay } from '@/lib/format';

interface ChangeListProps {
  entries: ChangeEntry[];
  onOpen: (competitorId: string, changeId: string) => void;
  showNames?: boolean;
}

/** Grouped by day, in the order given. */
export function ChangeList({ entries, onOpen, showNames = true }: ChangeListProps) {
  if (entries.length === 0) {
    return <p className="empty">No changes found yet. The first check saves a starting point, and later checks are compared with it.</p>;
  }

  const days = new Map<string, ChangeEntry[]>();
  for (const entry of entries) {
    const day = formatDay(entry.change.detectedAt);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }

  return Array.from(days, ([day, items]) => (
    <section key={day} className="day">
      <h3 className="day-title">{day}</h3>
      <ul>
        {items.map(({ competitor, change }) => (
          <li key={change.id}>
            <div className="day-what">
              <p className="day-who">
                {showNames && <a href={competitorHref(competitor.id)}>{domainOf(competitor.url)}</a>}
                <Impact level={change.aiSummary?.significance} />
              </p>
              <p>{describeChange(change)}</p>
            </div>
            <button type="button" className="btn" onClick={() => onOpen(competitor.id, change.id)}>
              See what changed
            </button>
          </li>
        ))}
      </ul>
    </section>
  ));
}
