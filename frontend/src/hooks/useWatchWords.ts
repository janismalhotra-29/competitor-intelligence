import { useEffect, useState } from 'react';
import { addWatchWord, fetchWatchWords, removeWatchWord } from '@/lib/api';
import { errorMessage } from '@/lib/format';
import type { WatchWord } from '@/types';

export function useWatchWords() {
  const [words, setWords] = useState<WatchWord[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchWatchWords()
      .then((data) => active && setWords(data))
      .catch((err: unknown) => active && setError(errorMessage(err)));
    return () => {
      active = false;
    };
  }, []);

  const addMutation = async (word: string) => {
    const saved = await addWatchWord(word);
    setWords((prev) => [...(prev ?? []), saved]);
  };

  const removeMutation = async (id: string) => {
    await removeWatchWord(id);
    setWords((prev) => (prev ?? []).filter((w) => w.id !== id));
  };

  return { queries: { words, error }, mutations: { addMutation, removeMutation } };
}
