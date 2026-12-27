// Links to another page go straight there
const START_PAGES = ['', '#overview'];

/** The opening screen plays every time the site is opened, but not when moving around inside it. */
export const openedAtStart = typeof window !== 'undefined' && START_PAGES.includes(window.location.hash);
