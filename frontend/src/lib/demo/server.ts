import { domainOf } from '@/lib/format';
import type { BattlecardPayload, Change, ExecutiveDigestPayload, Snapshot } from '@/types';
import { createDemoState, HIDDEN_CHANGE, mentionsIn, RIDGELINE_NEW_PLANS, ridgelineNewRecord, toAlert, toChange } from './data';

/**
 * Stands in for the backend in the public demo. It answers the same requests from
 * sample data held in memory, so a visitor's actions disappear when they reload.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const FOUND_ID = 'ridgeline-found';
const state = createDemoState();

class DemoError extends Error {}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const features = (raw?: string | null): string[] => JSON.parse(raw || '[]');

function find(id: string) {
  const competitor = state.competitors.find((c) => c.id === id);
  if (!competitor) throw new DemoError('Competitor not found');
  return competitor;
}

async function check(id: string): Promise<Snapshot> {
  const competitor = find(id);
  await wait(1200);

  const previous = state.snapshots[id][0];
  const isNews = id === 'ridgeline' && !state.details[FOUND_ID];
  const now = new Date().toISOString();
  const snapshot: Snapshot = {
    ...previous,
    id: `${id}-check-${Date.now()}`,
    capturedAt: now,
    status: 'SUCCESS',
    screenshotUrl: isNews ? '/demo/ridgeline-after.png' : previous.screenshotUrl,
  };
  state.snapshots[id] = [snapshot, ...state.snapshots[id]];

  let change: Change = {
    id: `${snapshot.id}-result`,
    oldSnapshotId: previous.id,
    newSnapshotId: snapshot.id,
    hasChanges: false,
    diffSummary: 'No changes detected.',
    detectedAt: now,
    aiSummary: null,
  };
  if (isNews) {
    change = toChange(FOUND_ID, id, HIDDEN_CHANGE, now, previous.id, snapshot.id);
    state.details[change.id] = HIDDEN_CHANGE;
    state.plans[id] = RIDGELINE_NEW_PLANS;
    state.priceHistory[id] = [...state.priceHistory[id], ridgelineNewRecord(now)];
    const wordAlerts = state.watchWords.flatMap(({ word }) => {
      const mention = mentionsIn(HIDDEN_CHANGE, word);
      if (!mention) return [];
      const message = mention.appeared ? `"${word}" now appears on this page.` : `"${word}" is no longer on this page.`;
      return [{ ...toAlert(change, competitor, false), id: `alert-${change.id}-${word}`, message, significance: 'HIGH' }];
    });
    state.alerts = [...wordAlerts, toAlert(change, competitor, false), ...state.alerts];
  }
  state.changes[id] = [change, ...state.changes[id]];
  return snapshot;
}

function diff(competitorId: string, changeId: string) {
  const change = state.changes[competitorId]?.find((c) => c.id === changeId);
  const source = state.details[changeId];
  if (!change || !source) throw new DemoError('Change record not found');
  const snapshot = (id?: string | null) => state.snapshots[competitorId].find((s) => s.id === id) ?? null;
  return {
    changeId,
    competitorId,
    detectedAt: change.detectedAt,
    diffSummary: null,
    hasChanges: true,
    oldSnapshot: snapshot(change.oldSnapshotId),
    newSnapshot: snapshot(change.newSnapshotId),
    diffChunks: source.chunks,
    aiSummary: change.aiSummary,
    visualDiff: source.marked
      ? {
          diffImageUrl: `/demo/${competitorId}-marked.png`,
          diffPercentage: source.marked.percent,
          diffPixels: source.marked.pixels,
          totalPixels: 1280 * 720,
          width: 1280,
          height: 720,
        }
      : null,
  };
}

const realChanges = (id: string, since = 0) => state.changes[id].filter((c) => c.hasChanges && new Date(c.detectedAt).getTime() >= since);

function battlecard(): BattlecardPayload {
  const competitors = state.competitors.map((c) => ({
    id: c.id,
    url: c.url,
    domain: domainOf(c.url),
    headline: state.snapshots[c.id][0].pageTitle ?? '',
    velocity: 'LOW' as const,
    totalChanges: realChanges(c.id).length,
    totalSnapshots: state.snapshots[c.id].length,
    lastChecked: state.snapshots[c.id][0].capturedAt,
    pricingTiers: state.plans[c.id].map((p) => ({ name: p.name, price: p.price, period: p.period ?? null, features: features(p.features) })),
  }));
  const names = [...new Set(competitors.flatMap((c) => c.pricingTiers.flatMap((tier) => tier.features)))];
  const featureMatrix = names.map((feature) => ({
    feature,
    availability: Object.fromEntries(competitors.map((c) => [c.domain, c.pricingTiers.some((tier) => tier.features.includes(feature))])),
  }));
  const rows = featureMatrix.map((row) => `| ${row.feature} | ${competitors.map((c) => (row.availability[c.domain] ? 'Yes' : 'No')).join(' | ')} |`);
  return {
    generatedAt: new Date().toISOString(),
    totalCompetitors: competitors.length,
    mostActiveCompetitor: [...competitors].sort((a, b) => b.totalChanges - a.totalChanges)[0]?.domain ?? 'None',
    lowestEntryPrice: 'Free',
    totalTrackedFeatures: names.length,
    competitors,
    featureMatrix,
    strategicSummary: '',
    markdownReport: ['# Comparison (sample data)', '', `| Feature | ${competitors.map((c) => c.domain).join(' | ')} |`, `| :--- | ${competitors.map(() => ':---').join(' | ')} |`, ...rows].join('\n'),
  };
}

function digest(days: number): ExecutiveDigestPayload {
  const since = Date.now() - days * DAY_MS;
  const rank = { HIGH: 3, MEDIUM: 2, LOW: 1, NONE: 0, UNKNOWN: 0 };
  const highlights = state.competitors
    .flatMap((c) =>
      realChanges(c.id, since).map((change) => ({
        id: change.id,
        competitorDomain: domainOf(c.url),
        competitorUrl: c.url,
        significance: (change.aiSummary?.significance ?? 'UNKNOWN') as keyof typeof rank,
        summary: change.aiSummary?.analysis ?? '',
        diffSummary: null,
        detectedAt: change.detectedAt,
      })),
    )
    .sort((a, b) => rank[b.significance] - rank[a.significance] || b.detectedAt.localeCompare(a.detectedAt));
  const count = (level: string) => highlights.filter((h) => h.significance === level).length;
  const competitorBreakdown = state.competitors.map((c) => {
    const own = highlights.filter((h) => h.competitorUrl === c.url);
    return {
      id: c.id,
      domain: domainOf(c.url),
      url: c.url,
      changesCount: own.length,
      highImpactCount: own.filter((h) => h.significance === 'HIGH').length,
      latestHeadline: state.snapshots[c.id][0].pageTitle ?? '',
      pricingCount: state.plans[c.id].length,
      lowestPrice: state.plans[c.id][0]?.price ?? 'Not listed',
    };
  });
  const top = [...competitorBreakdown].sort((a, b) => b.changesCount - a.changesCount)[0];
  const topMover = top?.changesCount ? top.domain : 'None';
  const executiveBrief = highlights.length
    ? `In the last ${days} days, ${highlights.length} changes were found across ${state.competitors.length} competitors, ${count('HIGH')} of them high impact. ${topMover} changed the most.`
    : `No changes were found in the last ${days} days.`;
  return {
    generatedAt: new Date().toISOString(),
    periodDays: days,
    periodStart: new Date(since).toISOString(),
    periodEnd: new Date().toISOString(),
    totalCompetitors: state.competitors.length,
    totalChangesInPeriod: highlights.length,
    highImpactCount: count('HIGH'),
    mediumImpactCount: count('MEDIUM'),
    lowImpactCount: count('LOW'),
    totalPricingTiers: Object.values(state.plans).flat().length,
    topMover,
    executiveBrief,
    highlights,
    competitorBreakdown,
    markdownReport: [`# ${days}-day digest (sample data)`, '', executiveBrief, '', ...highlights.map((h) => `- **${h.competitorDomain}**: ${h.summary}`)].join('\n'),
  };
}

function report(id: string) {
  const competitor = find(id);
  const lines = [
    `# ${domainOf(competitor.url)} (sample data)`,
    '',
    '## Plans',
    ...state.plans[id].map((p) => `- ${p.name}: ${p.price} ${p.period}`),
    '',
    '## Changes',
    ...realChanges(id).map((c) => `- ${new Date(c.detectedAt).toLocaleDateString()}: ${c.aiSummary?.analysis}`),
  ];
  return { competitorId: id, competitorUrl: competitor.url, generatedAt: new Date().toISOString(), reportMarkdown: lines.join('\n') };
}

async function respond(method: string, url: URL, body: string): Promise<unknown> {
  const [resource, id, action, changeId] = url.pathname.split('/').filter(Boolean);
  const isRead = method === 'GET';

  switch (resource) {
    case 'competitors':
      if (!id) {
        if (isRead) return state.competitors;
        throw new DemoError("This demo can't visit real sites. Run the project yourself to add your own.");
      }
      if (method === 'DELETE') {
        state.competitors = state.competitors.filter((c) => c.id !== id);
        state.alerts = state.alerts.filter((a) => a.competitorId !== id);
        return { id };
      }
      if (action === 'snapshots') return isRead ? state.snapshots[id] : check(id);
      if (action === 'changes') return changeId ? diff(id, changeId) : state.changes[id];
      if (action === 'pricing') return state.plans[id];
      if (action === 'price-history') return state.priceHistory[id];
      if (action === 'report') return report(id);
      break;
    case 'alerts':
      if (id === 'config') {
        if (isRead) return { slackWebhookUrl: '', discordWebhookUrl: '', minSeverity: 'HIGH', slackEnabled: false, discordEnabled: false };
        throw new DemoError("Alert settings can't be saved in the demo.");
      }
      if (id === 'test-webhook') throw new DemoError("The demo doesn't send messages.");
      if (method === 'PATCH') state.alerts = state.alerts.map((a) => (id === 'read-all' || a.id === id ? { ...a, isRead: true } : a));
      return state.alerts;
    case 'own-company':
      if (!isRead) state.ownCompany = JSON.parse(body);
      return state.ownCompany;
    case 'watch-words': {
      if (isRead) return state.watchWords;
      if (method === 'DELETE') {
        state.watchWords = state.watchWords.filter((w) => w.id !== decodeURIComponent(id));
        return { id };
      }
      const word: string = JSON.parse(body).word;
      if (state.watchWords.some((w) => w.word.toLowerCase() === word.toLowerCase())) throw new DemoError(`"${word}" is already on the list.`);
      const saved = { id: word, word, createdAt: new Date().toISOString() };
      state.watchWords = [...state.watchWords, saved];
      return saved;
    }
    case 'benchmark':
      return battlecard();
    case 'digest':
      if (id === 'send') throw new DemoError("The demo doesn't send messages.");
      return digest(Number(url.searchParams.get('days')) || 7);
  }
  throw new DemoError('Not available in the demo.');
}

export async function demoFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return Response.json(await respond(init?.method ?? 'GET', new URL(input, 'http://demo'), String(init?.body ?? '')));
  } catch (err: unknown) {
    if (err instanceof DemoError) return Response.json({ message: err.message }, { status: 400 });
    throw err;
  }
}
