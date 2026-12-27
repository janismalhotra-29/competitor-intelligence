import { describe, expect, it } from 'vitest';
import type { AiSummary, Change, Competitor, OwnCompany, PriceRecord, PricingPlan, Snapshot } from '@/types';
import { storyOf } from './story';

const company = (id: string): Competitor => ({ id, url: `https://${id}.example`, createdAt: '' });
const snapshot = (id: string) => ({ id, status: 'SUCCESS', screenshotUrl: `/${id}.png` }) as Snapshot;
const plan = (price: string) => [{ name: 'Pro', price, period: 'monthly' }] as PricingPlan[];
const change = (day: number) =>
  ({ id: `c${day}`, detectedAt: `2026-01-${day}T02:00:00Z`, oldSnapshotId: 'old', hasChanges: true, aiSummary: { analysis: 'They now offer Hindi. The rest is the same.' } as AiSummary }) as Change;
const prices = (day: number, price: string) => ({ recordedAt: `2026-01-${day}T02:00:00Z`, plans: plan(price) }) as PriceRecord;

/** acme moved its price, zeta changed its text, and quiet changed nothing */
const data = (own = '$13') => ({
  competitors: [company('quiet'), company('zeta'), company('acme')],
  snapshotsMap: { acme: [snapshot('new'), snapshot('old')], zeta: [snapshot('zeta'), snapshot('old')], quiet: [snapshot('quiet')] },
  changesMap: { acme: [change(20)], zeta: [change(15)] },
  pricingMap: { acme: plan('$15'), zeta: plan('$9'), quiet: plan('$20') },
  priceHistoryMap: { acme: [prices(20, '$15'), prices(10, '$12')] },
  company: { name: 'Me', price: own, features: [] } as unknown as OwnCompany,
});
const file = (url: string | null) => url?.split('/').at(-1);

describe('storyOf', () => {
  it('has a part for every competitor, the newest change first', () => {
    const story = storyOf(data())!;
    expect(story.parts.map((p) => [p.domain, file(p.before), file(p.after), p.price?.from.amount, p.price?.to.amount])).toEqual([
      ['acme.example', 'old.png', 'new.png', 12, 15],
      ['zeta.example', 'old.png', 'zeta.png', undefined, undefined],
      ['quiet.example', undefined, 'quiet.png', undefined, undefined],
    ]);
    expect(story.chapters.slice(1, 4).map((c) => c.title)).toEqual(['acme.example raised its price.', 'zeta.example changed its website.', 'quiet.example changed nothing so far.']);
    expect(story.chapters[2].text).toBe('They now offer Hindi.');
  });

  it('puts your price among theirs, and moves only the price that moved', () => {
    const story = storyOf(data())!;
    expect(story.towers.map((t) => `${t.name} ${t.from} ${t.to}`)).toEqual(['zeta.example 9 9', 'You 13 13', 'acme.example 12 15', 'quiet.example 20 20']);
    expect(story.chapters.at(-2)!.title).toBe('1 costs less than you, and 2 cost more.');
    expect(storyOf(data('$5'))!.chapters.at(-2)!.title).toBe('You are the cheapest.');
    expect(storyOf(data('$50'))!.chapters.at(-2)!.title).toBe('You are the most expensive.');
    expect(storyOf(data(''))!.chapters.at(-2)!.title).toBe('Now you see all prices side by side.');
  });

  it('leaves nobody out, however many there are', () => {
    const many = Array.from({ length: 12 }, (_, i) => company(`c${i}`));
    const snapshotsMap = Object.fromEntries(many.map(({ id }) => [id, [snapshot(id)]]));
    expect(storyOf({ ...data(), competitors: many, snapshotsMap })!.parts).toHaveLength(12);
  });

  it('leaves out the prices when there are none, and needs at least one picture', () => {
    const story = storyOf({ ...data(), pricingMap: {}, priceHistoryMap: {} })!;
    expect(story.towers).toEqual([]);
    expect(story.chapters).toHaveLength(5);
    expect(storyOf({ ...data(), snapshotsMap: {} })).toBeNull();
  });
});
