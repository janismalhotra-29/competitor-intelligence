'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowCounterClockwise, Pause, Play } from '@phosphor-icons/react';
import { plural } from '@/lib/format';
import type { Story } from '@/lib/story';
import type { StoryScene } from './storyScene';

/** Just before the end of a step, when everything in it has arrived */
const STILL_BEFORE_END = 0.4;

interface StoryPlayerProps {
  story: Story;
  onOpenCompetitor: (id: string) => void;
  onClose: () => void;
}

/** What every competitor did last, told in about 20 seconds for someone who has never seen the app. */
export function StoryPlayer({ story: latest, onOpenCompetitor, onClose }: StoryPlayerProps) {
  // Set once: the lists refresh in the background, and the story should not change while being watched
  const [story] = useState(latest);
  const [calm] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [chapter, setChapter] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [drawn, setDrawn] = useState<'loading' | 'ready' | 'unsupported'>('loading');
  const dialog = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<StoryScene | null>(null);
  const bars = useRef<(HTMLElement | null)[]>([]);

  const { chapters } = story;
  const startOf = (index: number) => chapters.slice(0, index).reduce((sum, c) => sum + c.seconds, 0);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    element?.focus();
    return () => element?.close();
  }, []);

  useEffect(() => {
    let active = true;
    const handleTime = (time: number) => {
      let start = 0;
      let current = 0;
      chapters.forEach(({ seconds }, i) => {
        if (time >= start) current = i;
        const bar = bars.current[i];
        if (bar) bar.style.scale = `${Math.min(1, Math.max(0, (time - start) / seconds))} 1`;
        start += seconds;
      });
      setChapter(current);
      setEnded(time >= start);
      if (time >= start) setPlaying(false);
    };
    Promise.all([import('./storyScene'), document.fonts.load('800 80px "Archivo Variable"')])
      .then(([{ StoryScene }]) => {
        if (!active || !host.current) return;
        scene.current = new StoryScene(host.current, story, handleTime);
        setDrawn('ready');
        // Without movement, every step is a still picture of how it ends
        if (calm) scene.current.seek(chapters[0].seconds - STILL_BEFORE_END);
        else setPlaying(true);
      })
      .catch(() => active && setDrawn('unsupported'));
    return () => {
      active = false;
      scene.current?.destroy();
      scene.current = null;
    };
  }, [story, chapters, calm]);

  useEffect(() => {
    if (playing) scene.current?.play();
    else scene.current?.pause();
  }, [playing, drawn]);

  const isManual = calm || drawn === 'unsupported';

  const go = (index: number) => {
    if (index < 0) return;
    if (index >= chapters.length) {
      if (isManual) setEnded(true);
      return;
    }
    setEnded(false);
    setChapter(index);
    scene.current?.seek(startOf(index) + (calm ? chapters[index].seconds - STILL_BEFORE_END : 0));
    if (!isManual) setPlaying(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') go(chapter + 1);
    else if (e.key === 'ArrowLeft') go(chapter - 1);
    else if (e.key === ' ' && e.target === dialog.current && !isManual && !ended) setPlaying(!playing);
    else return;
    e.preventDefault();
  };

  const { title, text } = chapters[chapter];
  const part = story.parts[Math.min(story.parts.length, Math.max(1, chapter)) - 1];
  const [newest] = story.parts;
  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      className="intro tone story"
      aria-label="What your competitors did"
      onKeyDown={handleKeyDown}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header className="story-head">
        <ol>
          {chapters.map((c, i) => (
            <li key={c.title}>
              <button type="button" aria-label={`Step ${i + 1}: ${c.title}`} aria-current={i === chapter ? 'step' : undefined} onClick={() => go(i)}>
                <span ref={(element) => void (bars.current[i] = element)} style={drawn === 'unsupported' && i <= chapter ? { scale: '1 1' } : undefined} />
              </button>
            </li>
          ))}
        </ol>
        {!ended && (
          <button type="button" className="btn" onClick={onClose}>
            Skip
          </button>
        )}
      </header>

      {drawn === 'unsupported' ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="story-flat" src={part.after} alt={`The website ${part.domain}`} />
      ) : (
        <div className="story-canvas" ref={host} aria-hidden="true" />
      )}

      {chapter === chapters.length - 1 && (
        <div className="story-alert">
          <b>{chapters[1].title}</b>
          {newest.price && <span>{chapters[1].text}</span>}
          {story.parts.length > 1 && <span>and {plural(story.parts.length - 1, 'more message')}</span>}
        </div>
      )}

      <div className="story-words">
        <div aria-live="polite" key={ended ? 'end' : chapter}>
          <h1>{ended ? 'No surprises from your competitors.' : title}</h1>
          <p>{ended ? 'The dashboard shows every change and every price.' : text}</p>
        </div>
        <div className="story-actions">
          {ended ? (
            <>
              <button type="button" className="btn btn-primary" onClick={onClose}>
                Go to dashboard
              </button>
              <button type="button" className="btn" onClick={() => onOpenCompetitor(newest.id)}>
                Open {newest.domain}
              </button>
              <button type="button" className="icon-btn" aria-label="Watch again" onClick={() => go(0)}>
                <ArrowCounterClockwise size={20} />
              </button>
            </>
          ) : isManual ? (
            <button type="button" className="btn btn-primary" onClick={() => go(chapter + 1)}>
              Next
            </button>
          ) : (
            <button type="button" className="icon-btn" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <Pause size={20} /> : <Play size={20} />}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
