import { useSyncExternalStore } from 'react';

export const VIEWS = ['overview', 'changes', 'compare', 'digest'] as const;
export type View = (typeof VIEWS)[number];

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function read(): View {
  const hash = window.location.hash.slice(1);
  return VIEWS.find((view) => view === hash) ?? 'overview';
}

/** Keeps the current page in the URL hash, so Back works and pages can be linked to. */
export function useView(): [View, (view: View) => void] {
  const view = useSyncExternalStore<View>(subscribe, read, () => 'overview');
  return [view, (next) => (window.location.hash = next)];
}
