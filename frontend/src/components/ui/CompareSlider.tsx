'use client';

import React, { useState } from 'react';
import { ArrowsHorizontal } from '@phosphor-icons/react';

interface CompareSliderProps {
  before: string;
  after: string;
  /** Shown instead if either screenshot is missing */
  fallback?: React.ReactNode;
}

export function CompareSlider({ before, after, fallback = null }: CompareSliderProps) {
  const [position, setPosition] = useState(50);
  const [failed, setFailed] = useState(false);

  if (failed) return <>{fallback}</>;

  return (
    <div className="slider" style={{ '--at': `${position}%` } as React.CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={after} alt="The page after the change" onError={() => setFailed(true)} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="slider-before" src={before} alt="The page before the change" onError={() => setFailed(true)} />
      <span className="slider-tag slider-tag-before">Before</span>
      <span className="slider-tag slider-tag-after">After</span>
      <input
        type="range"
        min={0}
        max={100}
        value={position}
        onChange={(e) => setPosition(Number(e.target.value))}
        aria-label="Drag to compare before and after"
      />
      <span className="slider-line" aria-hidden="true">
        <span className="slider-handle">
          <ArrowsHorizontal size={18} weight="bold" />
        </span>
      </span>
    </div>
  );
}
