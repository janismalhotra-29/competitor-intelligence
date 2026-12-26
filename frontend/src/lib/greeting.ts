const KEY = 'intro-seen';

// A link to a certain page goes straight there
const openedAtStart = typeof window !== 'undefined' && window.location.hash === '';

/** The opening screen shows once per visit. */
export function shouldGreet(): boolean {
  try {
    return openedAtStart && sessionStorage.getItem(KEY) === null;
  } catch {
    return openedAtStart;
  }
}

export function markGreeted(): void {
  try {
    sessionStorage.setItem(KEY, '1');
  } catch {
    // Private windows may refuse storage; the screen then simply shows again next time
  }
}
