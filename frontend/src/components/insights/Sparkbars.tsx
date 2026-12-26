import { weeklyActivity } from '@/lib/insights';
import type { Change } from '@/types';

const WEEKS = 12;

/** A small picture of the last 12 weeks. The full chart carries the details. */
export function Sparkbars({ changes, color, now }: { changes: Change[]; color: string; now: number }) {
  const weeks = weeklyActivity(changes, WEEKS, now);
  const tallest = Math.max(3, ...weeks.map((w) => w.score));
  return (
    <span className="spark" aria-hidden="true">
      {weeks.map((week, i) => (
        <span key={i} style={{ height: `${Math.max(6, (week.score / tallest) * 100)}%`, background: week.score ? color : undefined, animationDelay: `${i * 0.03}s` }} />
      ))}
    </span>
  );
}
