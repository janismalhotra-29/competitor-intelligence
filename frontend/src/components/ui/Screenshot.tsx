'use client';

import React, { useState } from 'react';
import { Browser } from '@phosphor-icons/react';
import { API_URL } from '@/lib/api';
import type { Snapshot } from '@/types';

export function latestScreenshot(snapshots: Snapshot[]): Snapshot | undefined {
  return snapshots.find((s) => s.status === 'SUCCESS' && s.screenshotUrl);
}

export function Screenshot({ snapshot, alt }: { snapshot?: Snapshot; alt: string }) {
  const [failedId, setFailedId] = useState('');

  if (!snapshot || failedId === snapshot.id) {
    return (
      <div className="screenshot screenshot-empty">
        <Browser size={32} weight="light" />
        <span>No screenshot yet</span>
      </div>
    );
  }
  return (
    <div className="screenshot">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={API_URL + snapshot.screenshotUrl} alt={alt} loading="lazy" onError={() => setFailedId(snapshot.id)} />
    </div>
  );
}
