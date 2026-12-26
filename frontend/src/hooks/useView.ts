import { useMemo, useSyncExternalStore } from 'react';

export const VIEWS = ['overview', 'changes', 'compare', 'digest'] as const;
export type View = (typeof VIEWS)[number];
export type Route = { view: View; competitorId?: undefined } | { view: 'competitor'; competitorId: string };

const COMPETITOR_PREFIX = 'competitor-';

export const competitorHref = (id: string) => `#competitor-${id}`;

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function parse(hash: string): Route {
  const name = hash.replace(/^#/, '');
  if (name.startsWith(COMPETITOR_PREFIX)) return { view: 'competitor', competitorId: name.slice(COMPETITOR_PREFIX.length) };
  return { view: VIEWS.find((view) => view === name) ?? 'overview' };
}

/** Keeps the current page in the URL hash, so Back works and pages can be linked to. */
export function useView(): [Route, (hash: string) => void] {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => '',
  );
  return [useMemo(() => parse(hash), [hash]), (next) => (window.location.hash = next)];
}
