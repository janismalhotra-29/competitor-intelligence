import { API_URL } from './api';
import { describeChange, domainOf, plural } from './format';
import { competitorColors, entryPrice, formatMoney, mainCurrency, type Money } from './insights';
import { siteVersions } from './siteVersions';
import { ownPrice } from './standing';
import type { Change, Competitor, OwnCompany, PriceRecord, PricingPlan, Snapshot } from '@/types';

export type StoryTower = { name: string; color: string; from: number; to: number; isOwn: boolean };
/** What one competitor did last. Without `before`, there was nothing to compare yet. */
export type StoryPart = {
  id: string;
  domain: string;
  color: string;
  before: string | null;
  after: string;
  price: { from: Money; to: Money } | null;
};
export type Story = {
  /** One per competitor with a picture, the newest change first */
  parts: StoryPart[];
  /** The cheapest first, by today's price */
  towers: StoryTower[];
  currency: string;
  /** All websites, one chapter per part, all prices, and the message */
  chapters: { title: string; text: string; seconds: number }[];
  seconds: number;
};

interface Data {
  competitors: Competitor[];
  snapshotsMap: Record<string, Snapshot[]>;
  changesMap: Record<string, Change[]>;
  pricingMap: Record<string, PricingPlan[]>;
  priceHistoryMap: Record<string, PriceRecord[]>;
  company: OwnCompany | null;
}

/** More would not fit around the viewer, nor in half a minute */
const MOST_PARTS = 6;

const firstSentence = (text: string) => text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;

type Told = StoryPart & { time: number; title: string; text: string; seconds: number };

/** Its newest price change, or else its newest change, or else how it looks today. */
function tell(competitor: Competitor, color: string, data: Data): Told | null {
  const { id } = competitor;
  const domain = domainOf(competitor.url);
  const versions = siteVersions(competitor, data.snapshotsMap[id] ?? [], data.changesMap[id] ?? [], data.pricingMap[id] ?? [], data.priceHistoryMap[id] ?? []);
  if (versions.length === 0) return null;

  const moves = versions.slice(0, -1).flatMap((version, i) => {
    const [from, to] = [versions[i + 1], version].map((v) => entryPriceOf(v.plans));
    const price = from && to && from.currency === to.currency && from.amount !== to.amount ? { from, to } : null;
    return version.change ? [{ change: version.change, before: versions[i + 1].image, after: version.image, price }] : [];
  });
  const move = moves.find((m) => m.price) ?? moves[0];
  const shared = { id, domain, color };
  if (!move) {
    return { ...shared, before: null, after: API_URL + versions[0].image, price: null, time: 0, title: `${domain} changed nothing so far.`, text: 'The app keeps looking.', seconds: 2 };
  }

  const { change, price } = move;
  return {
    ...shared,
    before: API_URL + move.before,
    after: API_URL + move.after,
    price,
    time: Date.parse(change.detectedAt),
    title: price
      ? `${domain} ${price.to.amount > price.from.amount ? 'raised' : 'lowered'} its price.`
      : `${domain} changed its website.`,
    text: price ? `From ${formatMoney(price.from)} to ${formatMoney(price.to)}.` : firstSentence(describeChange(change)),
    // A price is seen at a glance, but a sentence has to be read
    seconds: price ? 2 : 3.5,
  };
}

const entryPriceOf = (plans: { money: Money }[]): Money | null =>
  plans.map((p) => p.money).filter((m) => m.amount > 0).sort((a, b) => a.amount - b.amount)[0] ?? null;

function whatItMeans(towers: StoryTower[]): { title: string; text: string } {
  const own = towers.find((t) => t.isOwn);
  if (!own) return { title: 'Now you see all prices side by side.', text: 'A taller tower means a higher price.' };
  const others = towers.filter((t) => !t.isOwn);
  const cheaper = others.filter((t) => t.to < own.to).length;
  const dearer = others.filter((t) => t.to > own.to).length;
  const cost = (count: number, how: string) => `${count} ${count === 1 ? 'costs' : 'cost'} ${how}`;
  let title = `${cost(cheaper, 'less')} than you, and ${cost(dearer, 'more')}.`;
  if (dearer === others.length) title = 'You are the cheapest.';
  else if (cheaper === others.length) title = 'You are the most expensive.';
  return { title, text: 'The pink tower is you. Taller means a higher price.' };
}

/** What every competitor did last, told in about 20 seconds. Null as long as there is no picture of any website. */
export function storyOf(data: Data): Story | null {
  const { competitors, pricingMap, company } = data;
  const colors = competitorColors(competitors);
  const told = competitors
    .flatMap((c) => tell(c, colors[c.id], data) ?? [])
    .sort((a, b) => b.time - a.time)
    .slice(0, MOST_PARTS);
  if (told.length === 0) return null;

  const own = ownPrice(company);
  const prices = competitors.map((c) => ({ id: c.id, name: domainOf(c.url), money: entryPrice(pricingMap[c.id] ?? []) }));
  const currency = mainCurrency(prices.map((p) => p.money)) || own?.currency || '';
  const towers: StoryTower[] = prices
    .filter((p) => told.some((part) => part.id === p.id))
    .flatMap(({ id, name, money }) => {
      if (money?.currency !== currency) return [];
      const price = told.find((part) => part.id === id)?.price;
      return [{ name, color: colors[id], from: price?.from.currency === currency ? price.from.amount : money.amount, to: money.amount, isOwn: false }];
    });
  if (towers.length > 0 && own?.currency === currency) towers.push({ name: 'You', color: 'var(--you)', from: own.amount, to: own.amount, isOwn: true });
  towers.sort((a, b) => a.to - b.to);

  const chapters = [
    { title: `Every night, we open the ${competitors.length === 1 ? 'website' : 'websites'} of your ${plural(competitors.length, 'competitor')}.`, text: 'You sleep. The app reads every page.', seconds: 3 },
    ...told.map(({ title, text, seconds }) => ({ title, text, seconds })),
    ...(towers.length > 0 ? [{ ...whatItMeans(towers), seconds: 4 }] : []),
    { title: 'You get a message about every change.', text: 'In Slack, Discord or this dashboard.', seconds: 3 },
  ];
  return {
    parts: told.map(({ id, domain, color, before, after, price }) => ({ id, domain, color, before, after, price })),
    towers,
    currency,
    chapters,
    seconds: chapters.reduce((sum, c) => sum + c.seconds, 0),
  };
}
