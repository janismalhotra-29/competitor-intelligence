import { API_URL } from '@/lib/api';
import { CompareSlider } from '@/components/ui/CompareSlider';
import { Impact } from '@/components/ui/Impact';
import { describeChange, domainOf, timeAgo } from '@/lib/format';
import type { Change, Competitor, Snapshot } from '@/types';

interface LatestChangeProps {
  competitor: Competitor;
  change: Change;
  snapshots: Snapshot[];
  onOpen: () => void;
}

export function LatestChange({ competitor, change, snapshots, onOpen }: LatestChangeProps) {
  const screenshotOf = (id?: string | null) => snapshots.find((s) => s.id === id)?.screenshotUrl;
  const before = screenshotOf(change.oldSnapshotId);
  const after = screenshotOf(change.newSnapshotId);

  return (
    <section className="latest" aria-labelledby="latest-title">
      <div className="latest-text">
        <h2 id="latest-title">Latest: {domainOf(competitor.url)}</h2>
        <p className="latest-meta">
          <span>Changed {timeAgo(change.detectedAt)}</span>
          <Impact level={change.aiSummary?.significance} />
        </p>
        <p className="latest-summary">{describeChange(change)}</p>
        <button type="button" className="btn btn-primary" onClick={onOpen}>
          See what changed
        </button>
      </div>
      {before && after && <CompareSlider key={change.id} before={API_URL + before} after={API_URL + after} />}
    </section>
  );
}
