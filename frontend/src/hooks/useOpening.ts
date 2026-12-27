import { useState } from 'react';
import { openedAtStart, rememberStory, storyAtStart, storyStartsItself } from '@/lib/greeting';

/** What plays before the dashboard: the wheel of cards, and from there the story. */
export function useOpening() {
  // Undecided until the opening screen was closed, or asked for
  const [introOpen, setIntroOpen] = useState<boolean | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [storyOpen, setStoryOpen] = useState(storyAtStart);

  return {
    introOpen: introOpen ?? openedAtStart,
    /** The closing animation runs, and the dashboard may already appear behind it */
    leaving,
    storyOpen,
    storyStartsItself: introOpen === null && storyStartsItself(),
    openIntro: () => setIntroOpen(true),
    startLeaving: () => setLeaving(true),
    openStory: () => {
      rememberStory();
      setStoryOpen(true);
    },
    finish: () => {
      setLeaving(false);
      setStoryOpen(false);
      setIntroOpen(false);
    },
  };
}
