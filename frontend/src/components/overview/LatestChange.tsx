import { API_URL } from '@/lib/api';
import { CompareSlider } from '@/components/ui/CompareSlider';
import { domainOf } from '@/lib/format';
import type { Change, Competitor, Snapshot } from '@/types';

interface LatestChangeProps {
  competitor: Competitor;
  change: Change;
  snapshots: Snapshot[];
  onOpen: () => void;
}

/** The newest change as pictures. Without both there is nothing to compare. */
export function LatestChange({ competitor, change, snapshots, onOpen }: LatestChangeProps) {
  const screenshotOf = (id?: string | null) => snapshots.find((s) => s.id === id)?.screenshotUrl;
  const before = screenshotOf(change.oldSnapshotId);
  const after = screenshotOf(change.newSnapshotId);
  if (!before || !after) return null;

  return (
    <section className="latest" aria-labelledby="latest-title">
      <div className="latest-text">
        <h2 id="latest-title">See it yourself: {domainOf(competitor.url)}</h2>
        <p>Drag the line to the left and right. On the left is the old page, on the right the new one.</p>
        <button type="button" className="btn" onClick={onOpen}>
          Show the changed words
        </button>
      </div>
      <CompareSlider key={change.id} before={API_URL + before} after={API_URL + after} />
    </section>
  );
}
