'use client';

import React, { useState } from 'react';
import { Bell, Plus, X } from '@phosphor-icons/react';
import { Dialog } from '@/components/ui/Dialog';
import { useWatchWords } from '@/hooks/useWatchWords';
import { errorMessage } from '@/lib/format';

const IDEAS = ['free trial', 'discount', 'AI', 'enterprise', 'refund'];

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

  const ideas = IDEAS.filter((idea) => !words?.some((saved) => saved.word.toLowerCase() === idea.toLowerCase()));

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await mutations.addMutation(word.trim());
      setWord('');
    });
  };

  return (
    <Dialog title="Watch words" description="Tell us a word that matters to you. When a competitor starts or stops using it, you get an alert." onClose={onClose}>
      {error ? (
        <p className="empty" role="alert">The words didn&apos;t load. Check that the backend is running, then open this again.</p>
      ) : !words ? (
        <p className="empty" role="status">Loading words…</p>
      ) : (
        <>
          <figure className="word-example">
            <figcaption>For example, you add “discount”. Later you get this:</figcaption>
            <p>
              <Bell size={22} weight="fill" aria-hidden="true" />
              <span>
                <b>pactly.example</b>
                “discount” now appears on this page.
              </span>
            </p>
          </figure>
          <form onSubmit={add}>
            <label htmlFor="watch-word">Word or phrase</label>
            <div className="add-row">
              <input id="watch-word" type="text" autoComplete="off" maxLength={60} placeholder="Type a word here" value={word} aria-describedby="watch-word-help" onChange={(e) => setWord(e.target.value)} />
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
            We start looking at the next check.
          </p>
          {ideas.length > 0 && (
            <div className="word-ideas" role="group" aria-label="Ideas">
              {ideas.map((idea) => (
                <button key={idea} type="button" disabled={busy} onClick={() => void run(() => mutations.addMutation(idea))}>
                  <Plus size={14} weight="bold" aria-hidden="true" />
                  {idea}
                </button>
              ))}
            </div>
          )}
          <h3 className="words-title">Words you watch now</h3>
          {words.length === 0 ? (
            <p className="empty">None yet. Type one, or click an idea.</p>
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
