'use client';

import React, { useState } from 'react';

const KEY = 'how-it-works-read';

const wasRead = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

const STEPS = [
  ['We visit', 'Every night, this tool opens the website of each competitor.'],
  ['We compare', 'It compares the page with the one from the last visit.'],
  ['We tell you', 'You see what is new, such as a price or a new offer.'],
];

/** For someone who has never seen this before. Stays away once it was read. */
export function HowItWorks() {
  const [read, setRead] = useState(wasRead);
  if (read) return null;

  const close = () => {
    setRead(true);
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      // It comes back next time, which does no harm
    }
  };

  return (
    <section className="how" aria-label="How it works">
      <ol>
        {STEPS.map(([title, text]) => (
          <li key={title}>
            <b>{title}</b>
            {text}
          </li>
        ))}
      </ol>
      <button type="button" className="btn" onClick={close}>
        Got it
      </button>
    </section>
  );
}
