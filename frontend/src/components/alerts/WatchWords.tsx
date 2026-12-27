'use client';

import React, { useState } from 'react';
import { X } from '@phosphor-icons/react';
import { Dialog } from '@/components/ui/Dialog';
import { useWatchWords } from '@/hooks/useWatchWords';
import { errorMessage } from '@/lib/format';

export function WatchWords({ onClose }: { onClose: () => void }) {
  const { queries, mutations } = useWatchWords();
  const { words, error } = queries;
  const [word, setWord] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setProblem('');
    try {
      await action();
    } catch (err: unknown) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await mutations.addMutation(word.trim());
      setWord('');
    });
  };

  return (
    <Dialog title="Watch words" description="Get a high impact alert when a word appears on a competitor's page, or disappears from it." onClose={onClose}>
      {error ? (
        <p className="empty" role="alert">The words didn&apos;t load. Check that the backend is running, then open this again.</p>
      ) : !words ? (
        <p className="empty" role="status">Loading words…</p>
      ) : (
        <>
          <form onSubmit={add}>
            <label htmlFor="watch-word">Word or phrase</label>
            <div className="add-row">
              <input id="watch-word" type="text" autoComplete="off" maxLength={60} placeholder="free trial" value={word} aria-describedby="watch-word-help" onChange={(e) => setWord(e.target.value)} />
              <button type="submit" className="btn btn-primary" disabled={busy || word.trim().length < 2}>
                Add
              </button>
            </div>
          </form>
          {problem && (
            <p className="field-error" role="alert">
              {problem}
            </p>
          )}
          <p id="watch-word-help" className="muted">
            Only whole words count: AI is not found in email. Words are looked for from the next check on.
          </p>
          {words.length === 0 ? (
            <p className="empty">No words yet. Good ones to start with: free trial, AI, enterprise, or your own company&apos;s name.</p>
          ) : (
            <ul className="words" aria-label="Your watch words">
              {words.map((saved) => (
                <li key={saved.id}>
                  {saved.word}
                  <button type="button" aria-label={`Stop watching ${saved.word}`} disabled={busy} onClick={() => void run(() => mutations.removeMutation(saved.id))}>
                    <X size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Dialog>
  );
}
