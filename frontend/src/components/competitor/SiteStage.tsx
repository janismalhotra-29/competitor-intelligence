'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from '@phosphor-icons/react';
import { useTheme } from '@/hooks/useTheme';
import { API_URL } from '@/lib/api';
import { describeChange, domainOf } from '@/lib/format';
import { formatMoney } from '@/lib/insights';
import { siteVersions } from '@/lib/siteVersions';
import { ownPrice } from '@/lib/standing';
import type { Change, Competitor, OwnCompany, PriceRecord, PricingPlan, Snapshot } from '@/types';
import type { SiteScene, SiteSceneData } from './siteScene';

interface SiteStageProps {
  competitor: Competitor;
  color: string;
  snapshots: Snapshot[];
  changes: Change[];
  plans: PricingPlan[];
  history: PriceRecord[];
  company: OwnCompany | null;
  checking: boolean;
  onCheck: () => void;
  onOpenChange: (competitorId: string, changeId: string) => void;
}

const MOST_TOWERS = 4;
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

/** Their website in 3D. Go back in time, and the page and the prices of that day come to the front. */
export function SiteStage({ competitor, color, snapshots, changes, plans, history, company, checking, onCheck, onOpenChange }: SiteStageProps) {
  const { theme } = useTheme();
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<SiteScene | null>(null);
  const [current, setCurrent] = useState(0);
  const [drawn, setDrawn] = useState<'loading' | 'ready' | 'unsupported'>('loading');

  const versions = useMemo(() => siteVersions(competitor, snapshots, changes, plans, history), [competitor, snapshots, changes, plans, history]);
  const data = useMemo<SiteSceneData>(() => {
    const own = ownPrice(company);
    // The cheapest first, by the newest price of each plan
    const newest = new Map(versions.toReversed().flatMap((v) => v.plans.map((p) => [p.name, p.money.amount] as const)));
    const names = [...newest].sort((a, b) => a[1] - b[1]).map(([name]) => name).slice(0, MOST_TOWERS);
    const highest = Math.max(1, own?.amount ?? 0, ...versions.flatMap((v) => v.plans.filter((p) => names.includes(p.name)).map((p) => p.money.amount)));
    const towers = names.map((name) => {
      const prices = versions.map((v) => v.plans.find((p) => p.name === name)?.money ?? null);
      return { name, color, heights: prices.map((m) => (m ? m.amount / highest : 0)), labels: prices.map((m) => (m ? formatMoney(m) : 'Not yet')) };
    });
    const isSame = own && versions[0]?.plans.some((p) => p.money.currency === own.currency);
    if (isSame) towers.push({ name: 'You', color: 'var(--you)', heights: versions.map(() => own.amount / highest), labels: versions.map(() => formatMoney(own)) });
    return { images: versions.map((v) => API_URL + v.image), towers };
  }, [versions, company, color]);
  // The lists refresh every few seconds; the scene is only rebuilt when something in it is different
  const key = JSON.stringify(data);

  const version = versions[Math.min(current, versions.length - 1)];
  const change = version?.change;
  const open = useRef(() => {});
  useEffect(() => {
    open.current = () => change && onOpenChange(competitor.id, change.id);
  });

  useEffect(() => {
    const parsed: SiteSceneData = JSON.parse(key);
    if (parsed.images.length === 0) return;
    let active = true;
    import('./siteScene')
      .then(({ SiteScene }) => {
        if (!active || !host.current) return;
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        scene.current = new SiteScene(host.current, calm, parsed, () => open.current());
        setCurrent(0);
        setDrawn('ready');
      })
      .catch(() => active && setDrawn('unsupported'));
    return () => {
      active = false;
      scene.current?.destroy();
      scene.current = null;
    };
    // The scene takes its colors from the theme
  }, [key, theme]);

  if (!version) {
    return (
      <section className="site-empty" aria-labelledby="site-title">
        <h2 id="site-title">See their website here in 3D</h2>
        <p>There is no picture of it yet. Check it once, and the page appears here with a price tower for every plan.</p>
        <button type="button" className="btn btn-primary" disabled={checking} onClick={onCheck}>
          {checking ? 'Checking…' : 'Check it now'}
        </button>
      </section>
    );
  }

  const go = (next: number) => {
    setCurrent(next);
    scene.current?.go(next);
  };

  return (
    <section className="site-stage" aria-labelledby="site-title">
      <div className="site-words">
        <h2 id="site-title">{current === 0 ? 'Their website today' : change ? `Their website on ${day(change.detectedAt)}` : 'The first page we saved'}</h2>
        <p aria-live="polite">{change ? `New on ${day(change.detectedAt)}: ${describeChange(change)}` : 'Nothing has changed since then.'}</p>
      </div>

      {drawn === 'unsupported' ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="site-flat" src={API_URL + version.image} alt={`The website ${domainOf(competitor.url)}`} />
      ) : (
        <div className="site-canvas" ref={host}>
          {drawn === 'loading' && <p className="scene-loading">Building the model…</p>}
        </div>
      )}

      <div className="site-time">
        <button type="button" className="btn" disabled={current >= versions.length - 1} onClick={() => go(current + 1)}>
          <ArrowLeft size={18} weight="bold" />
          Older page
        </button>
        <p>
          {versions.length > 1 ? `Page ${versions.length - current} of ${versions.length}` : 'Older pages appear here when the website changes.'}
        </p>
        <button type="button" className="btn" disabled={current === 0} onClick={() => go(current - 1)}>
          Newer page
          <ArrowRight size={18} weight="bold" />
        </button>
        {change && (
          <button type="button" className="btn btn-primary" onClick={() => onOpenChange(competitor.id, change.id)}>
            See what changed
          </button>
        )}
      </div>
    </section>
  );
}
