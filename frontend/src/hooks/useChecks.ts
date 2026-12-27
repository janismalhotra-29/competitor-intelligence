import { useState } from 'react';
import { toast } from '@xenon-kit/web';
import type { CheckResult } from '@/hooks/useCompetitors';
import { domainOf, plural } from '@/lib/format';
import type { Competitor } from '@/types';

function announce(domain: string, result: CheckResult) {
  switch (result.outcome) {
    case 'changed':
      return toast.success(`${domain} changed`, { description: 'Open it to see what is different.' });
    case 'same':
      return toast.info(`No change on ${domain}`);
    case 'first':
      return toast.success(`First snapshot of ${domain} saved`, { description: 'Later checks are compared with it.' });
    case 'pending':
      return toast.info(`${domain} was checked`, { description: 'The comparison is still running and will appear soon.' });
    case 'failed':
      return toast.error(`Couldn't check ${domain}`, { description: result.reason });
  }
}

/** "Check now" and "Check all", with a short message about what was found. */
export function useChecks(competitors: Competitor[], runCheck: (id: string) => Promise<CheckResult>, onChanged: () => void) {
  /** Set while "Check all" is running */
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const check = async (competitor: Competitor) => {
    const result = await runCheck(competitor.id);
    announce(domainOf(competitor.url), result);
    if (result.outcome === 'changed') onChanged();
  };

  const checkAll = async () => {
    const found = { changed: 0, failed: 0 };
    // One at a time, to go easy on the sites and on this computer
    for (const [done, { id }] of competitors.entries()) {
      setProgress({ done, total: competitors.length });
      const { outcome } = await runCheck(id);
      if (outcome === 'changed' || outcome === 'failed') found[outcome]++;
    }
    setProgress(null);
    if (found.changed > 0) onChanged();

    const title = found.changed > 0 ? `${plural(found.changed, 'competitor')} changed` : 'No changes found';
    if (found.failed > 0) toast.warning(title, { description: `${plural(found.failed, 'check')} failed.` });
    else toast.success(title);
  };

  return { check, checkAll, progress };
}
