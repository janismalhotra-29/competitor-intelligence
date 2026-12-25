import { API_URL } from '@/lib/api';
import { CompareSlider } from '@/components/ui/CompareSlider';
import { Impact } from '@/components/ui/Impact';
import { describeChange, domainOf, timeAgo } from '@/lib/format';
import type { Change, Competitor } from '@/types';

interface LatestChangeProps {
  competitor: Competitor;
  change: Change;
  onOpen: () => void;
}

const screenshot = (id: string) => `${API_URL}/snapshots/${id}/screenshot`;

export function LatestChange({ competitor, change, onOpen }: LatestChangeProps) {
  return (
    <section className="latest" aria-labelledby="latest-title">
      <div className="latest-text">
        <h2 id="latest-title">{domainOf(competitor.url)}</h2>
        <p className="latest-meta">
          <span>Changed {timeAgo(change.detectedAt)}</span>
          <Impact level={change.aiSummary?.significance} />
        </p>
        <p className="latest-summary">{describeChange(change)}</p>
        <button type="button" className="btn btn-primary" onClick={onOpen}>
          See what changed
        </button>
      </div>
      {change.oldSnapshotId && (
        <CompareSlider key={change.id} before={screenshot(change.oldSnapshotId)} after={screenshot(change.newSnapshotId)} />
      )}
    </section>
  );
}
