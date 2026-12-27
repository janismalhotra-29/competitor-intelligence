// Links to another page go straight there
const START_PAGES = ['', '#overview'];

/** The opening screen plays every time the site is opened, but not when moving around inside it. */
export const openedAtStart = typeof window !== 'undefined' && START_PAGES.includes(window.location.hash);

/** A link that ends in #story starts with the story, for someone who only has a minute. */
export const STORY_HASH = '#story';
export const storyAtStart = typeof window !== 'undefined' && window.location.hash === STORY_HASH;

const SEEN_KEY = 'story-seen';

/** Every visitor of the public demo is new. At work, nobody wants to see it every morning. */
export function storyStartsItself(): boolean {
  if (process.env.NEXT_PUBLIC_DEMO === '1') return true;
  try {
    return localStorage.getItem(SEEN_KEY) === null;
  } catch {
    return false;
  }
}

export function rememberStory(): void {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Then it starts by itself again next time
  }
}
