import { useCallback, useSyncExternalStore } from 'react';
import { THEME_KEY } from '@/lib/theme';

export type Theme = 'light' | 'dark';

const CHANGED = 'themechange';

// The inline script in layout.tsx sets this attribute before the first paint
const read = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

export function useTheme() {
  const theme = useSyncExternalStore<Theme>(subscribe, read, () => 'light');

  const toggleTheme = useCallback(() => {
    const next: Theme = read() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Private browsing can block storage; the choice then lasts until reload
    }
    window.dispatchEvent(new Event(CHANGED));
  }, []);

  return { theme, toggleTheme };
}
