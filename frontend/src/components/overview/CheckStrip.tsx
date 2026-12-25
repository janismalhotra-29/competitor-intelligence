import { formatDateTime, plural } from '@/lib/format';
import type { Change, Snapshot } from '@/types';

const VISIBLE_CHECKS = 14;

interface CheckStripProps {
  domain: string;
  snapshots: Snapshot[];
  changes: Change[];
  onOpen: (changeId: string) => void;
}

/** One mark per check, oldest first: a short tick is "no change", a tall highlighted bar is a change. */
export function CheckStrip({ domain, snapshots, changes, onOpen }: CheckStripProps) {
  if (snapshots.length === 0) return <span className="muted">Not checked yet</span>;

  const changeBySnapshot = new Map(changes.filter((c) => c.hasChanges).map((c) => [c.newSnapshotId, c]));
  const recent = snapshots.slice(0, VISIBLE_CHECKS).reverse();
  const changed = recent.filter((s) => changeBySnapshot.has(s.id)).length;

  return (
    <div className="strip" role="group" aria-label={`${domain}: ${plural(changed, 'change')} in the last ${plural(recent.length, 'check')}`}>
      {recent.map((snapshot) => {
        const change = changeBySnapshot.get(snapshot.id);
        const when = formatDateTime(snapshot.capturedAt);
        if (change) {
          return (
            <button key={snapshot.id} type="button" className="tick" onClick={() => onOpen(change.id)} aria-label={`See what changed on ${when}`} title={`Changed, ${when}`}>
              <span className="tick-changed" />
            </button>
          );
        }
        const failed = snapshot.status !== 'SUCCESS';
        return (
          <span key={snapshot.id} className="tick" title={`${failed ? 'Check failed' : 'No change'}, ${when}`}>
            <span className={failed ? 'tick-failed' : 'tick-same'} />
          </span>
        );
      })}
    </div>
  );
}
