'use client';

import React, { useState } from 'react';
import { API_URL } from '@/lib/api';
import { LayerView } from './LayerView';
import { CompareSlider } from '@/components/ui/CompareSlider';
import { Dialog } from '@/components/ui/Dialog';
import { Impact } from '@/components/ui/Impact';
import { Segmented } from '@/components/ui/Segmented';
import { formatDateTime } from '@/lib/format';
import type { ChangeDiffResult, DiffChunk } from '@/types';

const CONTEXT_LINES = 2;

function UnchangedText({ value, isFirst, isLast }: { value: string; isFirst: boolean; isLast: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const lines = value.replace(/\n$/, '').split('\n');
  const head = isFirst ? 0 : CONTEXT_LINES;
  const tail = isLast ? 0 : CONTEXT_LINES;
  const hidden = lines.length - head - tail;

  if (expanded || hidden <= 1) return <p className="diff-same">{lines.join('\n')}</p>;
  return (
    <>
      {head > 0 && <p className="diff-same">{lines.slice(0, head).join('\n')}</p>}
      <button type="button" className="diff-more" onClick={() => setExpanded(true)}>
        Show {hidden} unchanged lines
      </button>
      {tail > 0 && <p className="diff-same">{lines.slice(-tail).join('\n')}</p>}
    </>
  );
}

function TextDiff({ chunks }: { chunks: DiffChunk[] }) {
  if (!chunks.some((c) => c.added || c.removed)) return <p className="empty">The text is the same. Look at the screenshots instead.</p>;
  return (
    <div className="diff">
      {chunks.map((chunk, i) => {
        if (chunk.removed) return <del key={i}>{chunk.value.trimEnd()}</del>;
        if (chunk.added) return <ins key={i}>{chunk.value.trimEnd()}</ins>;
        return <UnchangedText key={i} value={chunk.value} isFirst={i === 0} isLast={i === chunks.length - 1} />;
      })}
    </div>
  );
}

function Screenshots({ diff }: { diff: ChangeDiffResult }) {
  const [mode, setMode] = useState<'slider' | 'layers' | 'side' | 'marked'>('slider');
  const before = diff.oldSnapshot?.screenshotUrl;
  const after = diff.newSnapshot?.screenshotUrl;
  const missing = <p className="empty">Screenshots for this change aren&apos;t available.</p>;

  if (!before || !after) return missing;

  return (
    <div className="shots">
      <div className="shots-bar">
        <Segmented
          label="How to compare the screenshots"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'slider', label: 'Slide' },
            { value: 'layers', label: '3D layers' },
            { value: 'side', label: 'Side by side' },
            ...(diff.visualDiff ? [{ value: 'marked' as const, label: 'Differences marked' }] : []),
          ]}
        />
        {diff.visualDiff && <span className="muted">{diff.visualDiff.diffPercentage}% of the screenshot changed</span>}
      </div>
      {mode === 'slider' && <CompareSlider before={API_URL + before} after={API_URL + after} fallback={missing} />}
      {mode === 'layers' && <LayerView before={API_URL + before} after={API_URL + after} marked={diff.visualDiff ? API_URL + diff.visualDiff.diffImageUrl : undefined} />}
      {mode === 'side' && (
        <div className="shots-side">
          {[
            { label: 'Before', src: before },
            { label: 'After', src: after },
          ].map(({ label, src }) => (
            <figure key={label}>
              <figcaption>{label}</figcaption>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={API_URL + src} alt={`The page ${label.toLowerCase()} the change`} />
            </figure>
          ))}
        </div>
      )}
      {mode === 'marked' && diff.visualDiff && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="shot" src={API_URL + diff.visualDiff.diffImageUrl} alt="The new page with changed areas marked in red" />
      )}
    </div>
  );
}

interface DiffDialogProps {
  diff: ChangeDiffResult | null;
  domain: string;
  onClose: () => void;
}

export function DiffDialog({ diff, domain, onClose }: DiffDialogProps) {
  const [tab, setTab] = useState<'text' | 'screenshots'>('text');

  return (
    <Dialog
      title={domain ? `What changed on ${domain}` : 'What changed'}
      size="lg"
      onClose={onClose}
      description={
        diff?.oldSnapshot && diff.newSnapshot && `${formatDateTime(diff.oldSnapshot.capturedAt)} compared with ${formatDateTime(diff.newSnapshot.capturedAt)}`
      }
    >
      {!diff ? (
        <p className="empty" role="status">
          Comparing the two versions…
        </p>
      ) : (
        <>
          {diff.aiSummary && (
            <div className="diff-summary">
              <p>{diff.aiSummary.analysis}</p>
              <Impact level={diff.aiSummary.significance} />
            </div>
          )}
          {!diff.oldSnapshot ? (
            <>
              <p className="empty">There is no earlier version to compare with. This is the text that was saved.</p>
              <div className="diff">
                <p className="diff-same">{diff.diffChunks.map((c) => c.value).join('')}</p>
              </div>
            </>
          ) : (
            <>
              <Segmented
                label="What to compare"
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'text', label: 'Text' },
                  { value: 'screenshots', label: 'Screenshots' },
                ]}
              />
              {tab === 'text' ? <TextDiff chunks={diff.diffChunks} /> : <Screenshots diff={diff} />}
            </>
          )}
        </>
      )}
    </Dialog>
  );
}
