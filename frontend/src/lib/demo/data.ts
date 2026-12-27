import type { Alert, Change, Competitor, DiffChunk, OwnCompany, PriceRecord, PricingPlan, Snapshot, WatchWord } from '@/types';

/** Invented companies on .example addresses, which can never be real websites. */

const HOUR_MS = 60 * 60 * 1000;
const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR_MS).toISOString();
/** The nightly check, `days` nights back. */
const night = (days: number) => 9 + days * 24;

/** Twelve weeks of nightly checks. */
const NIGHTS = 84;

type DemoChange = {
  daysAgo: number;
  significance: 'HIGH' | 'MEDIUM' | 'LOW';
  analysis: string;
  chunks: DiffChunk[];
  /** The picture that marks the differences, and how large they are. Only the newest changes have screenshots. */
  marked?: { image: string; percent: number; pixels: number };
};

type DemoCompany = {
  title: string;
  changes: DemoChange[];
  /** Newest first. The last entry is where the history starts. */
  prices: { daysAgo: number; plans: Record<string, number> }[];
  features: Record<string, string[]>;
  failedNight?: number;
};

const same = (value: string): DiffChunk => ({ value: `${value}\n`, added: false, removed: false });
const added = (value: string): DiffChunk => ({ value: `${value}\n`, added: true, removed: false });
const removed = (value: string): DiffChunk => ({ value: `${value}\n`, added: false, removed: true });

const change = (daysAgo: number, significance: DemoChange['significance'], analysis: string, ...chunks: DiffChunk[]): DemoChange => ({
  daysAgo,
  significance,
  analysis,
  chunks,
});

const NAV = 'Product\nPricing\nCustomers\nStart free';

const COMPANIES: Record<string, DemoCompany> = {
  northbeam: {
    title: 'Northbeam Tasks',
    features: {
      Free: ['Boards'],
      Team: ['Boards', 'Timelines', 'AI assistant', 'Guest access'],
      Business: ['Boards', 'Timelines', 'AI assistant', 'Guest access', 'Single sign-on', 'Audit log'],
    },
    prices: [
      { daysAgo: 0, plans: { Free: 0, Team: 15, Business: 29 } },
      { daysAgo: 52, plans: { Free: 0, Team: 12, Business: 24 } },
      { daysAgo: NIGHTS + 1, plans: { Free: 0, Team: 10, Business: 22 } },
    ],
    changes: [
      {
        ...change(
          0,
          'HIGH',
          'The Team plan now costs $15 per person. It was $12. The Business plan went from $24 to $29. The Free plan is now for 3 people, not 5. The main title now talks about AI.',
          same(`Northbeam Tasks\n${NAV}`),
          removed('Project planning your whole team will use\nBoards, timelines and docs in one place.'),
          added('Project planning with AI built in\nBoards, timelines, docs and an assistant that writes the update for you.'),
          same('Free\n$0'),
          removed('Up to 5 people'),
          added('Up to 3 people'),
          same('Team'),
          removed('$12'),
          added('$15'),
          same('per person, monthly\nBusiness'),
          removed('$24'),
          added('$29'),
          same('per person, monthly'),
        ),
      },
      change(5, 'LOW', 'The homepage now says that 4,000 teams use the product.', same('Business\n$24'), added('Trusted by 4,000 teams'), same('Security\nContact')),
      change(19, 'MEDIUM', 'The free trial is now 30 days instead of 14.', same('Try every feature'), removed('Free for 14 days'), added('Free for 30 days'), same('No card needed')),
      change(38, 'MEDIUM', 'Timelines are now part of the cheaper Team plan.', same('Team\nBoards'), added('Timelines'), same('Guest access')),
      change(52, 'HIGH', 'The Team plan went from $10 to $12, and the Business plan from $22 to $24.', same('Team'), removed('$10'), added('$12'), same('Business'), removed('$22'), added('$24')),
      change(66, 'LOW', 'A new customer quote replaced the old one.', same('What teams say'), removed('“It replaced three tools for us.”'), added('“We plan a quarter in one afternoon.”')),
    ],
  },
  kaam: {
    title: 'Kaam',
    failedNight: 5,
    features: { Starter: ['Boards', 'GST billing'], Growth: ['Boards', 'GST billing', 'WhatsApp reminders', 'Guest access'] },
    prices: [
      { daysAgo: 14, plans: { Starter: 6, Growth: 18 } },
      { daysAgo: NIGHTS + 1, plans: { Starter: 5, Growth: 14 } },
    ],
    changes: [
      {
        ...change(
          2,
          'MEDIUM',
          'They now offer the product in Hindi.',
          same(`Kaam\n${NAV}\nWork management for growing Indian teams`),
          removed('GST-ready billing and WhatsApp reminders.'),
          added('GST-ready billing, WhatsApp reminders and Hindi support.'),
          same('Starter\n$6\nGrowth\n$18'),
        ),
      },
      change(14, 'HIGH', 'The Starter plan went from $5 to $6, and the Growth plan from $14 to $18.', same('Starter'), removed('$5'), added('$6'), same('Growth'), removed('$14'), added('$18')),
      change(21, 'LOW', 'Added a careers link to the footer.', same('About\nBlog'), added('Careers'), same('Contact')),
      change(33, 'MEDIUM', 'WhatsApp reminders were added to the Growth plan.', same('Growth\nGST billing'), added('WhatsApp reminders')),
      change(47, 'LOW', 'The support hours are now listed.', same('Contact'), added('Support 9 am to 9 pm IST')),
      change(70, 'MEDIUM', 'The homepage is now written for growing teams, not for freelancers.', removed('Work management for freelancers'), added('Work management for growing Indian teams')),
    ],
  },
  ridgeline: {
    title: 'Ridgeline',
    features: { Solo: ['Roadmaps'], Studio: ['Roadmaps', 'Guest access'], Agency: ['Roadmaps', 'Guest access', 'Client workspaces'] },
    prices: [
      { daysAgo: 40, plans: { Solo: 9, Studio: 39 } },
      { daysAgo: NIGHTS + 1, plans: { Solo: 12, Studio: 39 } },
    ],
    changes: [
      change(40, 'HIGH', 'The Solo plan is cheaper. It went from $12 to $9.', same('Solo'), removed('$12'), added('$9'), same('Studio\n$39')),
      change(58, 'LOW', 'The blog moved into the top menu.', same('Product\nPricing'), added('Blog'), same('Customers')),
      change(73, 'MEDIUM', 'Roadmaps can now be shared with guests on the Studio plan.', same('Studio\nRoadmaps'), added('Guest access')),
    ],
  },
  loomstead: {
    title: 'Loomstead',
    features: { Basic: ['Boards', 'Timelines'], Pro: ['Boards', 'Timelines', 'AI assistant', 'Audit log', 'Client workspaces'] },
    prices: [
      { daysAgo: 30, plans: { Basic: 14, Pro: 49 } },
      { daysAgo: 61, plans: { Basic: 17, Pro: 49 } },
      { daysAgo: NIGHTS + 1, plans: { Basic: 19, Pro: 49 } },
    ],
    changes: [
      {
        ...change(
          3,
          'MEDIUM',
          'The main title is new. It now promises summaries written by AI.',
          same(`Loomstead\n${NAV}`),
          removed('One quiet place for busy projects\nPlan the week, see the work, skip the meeting.'),
          added('Summaries your team did not have to write\nNew: AI recaps of every project, every Friday.'),
          same('Basic\n$14\nPro\n$49'),
        ),
      },
      change(11, 'LOW', 'The footer now links to a status page.', same('Security'), added('Status'), same('Contact')),
      change(30, 'HIGH', 'The Basic plan is cheaper again. It went from $17 to $14.', same('Basic'), removed('$17'), added('$14'), same('Pro\n$49')),
      change(44, 'LOW', 'Two new integrations are listed.', same('Works with'), added('Slack\nDrive')),
      change(61, 'HIGH', 'The Basic plan is cheaper. It went from $19 to $17.', same('Basic'), removed('$19'), added('$17'), same('Pro\n$49')),
      change(80, 'LOW', 'The cookie notice was reworded.', removed('We use cookies.'), added('We use only the cookies the site needs.')),
    ],
  },
  pactly: {
    title: 'Pactly',
    features: { Lite: ['Boards', 'Contracts'], Plus: ['Boards', 'Contracts', 'Guest access', 'Client workspaces', 'Audit log'] },
    prices: [
      { daysAgo: 23, plans: { Lite: 11, Plus: 20 } },
      { daysAgo: NIGHTS + 1, plans: { Lite: 8, Plus: 16 } },
    ],
    changes: [
      {
        ...change(
          1,
          'LOW',
          'The homepage now says that 900 studios use the product.',
          same(`Pactly\n${NAV}\nClient work, agreed and on track`),
          removed('Contracts, tasks and approvals together.'),
          added('Contracts, tasks and approvals together. Trusted by 900 studios.'),
          same('Lite\n$11\nPlus\n$20'),
        ),
      },
      change(9, 'MEDIUM', 'Approvals by email were added to the Plus plan.', same('Plus\nContracts'), added('Approve by email')),
      change(23, 'HIGH', 'The Lite plan went from $8 to $11, and the Plus plan from $16 to $20.', same('Lite'), removed('$8'), added('$11'), same('Plus'), removed('$16'), added('$20')),
      change(50, 'MEDIUM', 'Audit logs moved into the Plus plan.', same('Plus\nContracts'), added('Audit log')),
      change(64, 'LOW', 'The pricing page got a short list of questions and answers.', same('Plus\n$16'), added('Can I cancel any time?\nYes.')),
    ],
  },
};

export const DEMO_IDS = Object.keys(COMPANIES);

/** Per picture of a change: how much of the page is different, in percent and in pixels. Measured from the pictures in public/demo. */
const MARKS: Record<string, [number, number]> = {
  'northbeam-0': [2.73, 25181],
  'northbeam-1': [0.05, 460],
  'northbeam-2': [0.01, 71],
  'kaam-0': [2.76, 25481],
  'kaam-1': [0.03, 321],
  'kaam-2': [0.04, 336],
  'ridgeline-0': [0.06, 518],
  'ridgeline-1': [0.03, 246],
  'ridgeline-2': [0.02, 187],
  'loomstead-0': [7.45, 68652],
  'loomstead-1': [0.03, 248],
  'loomstead-2': [0.03, 280],
  'pactly-0': [0.04, 366],
  'pactly-1': [0.03, 321],
  'pactly-2': [0.11, 978],
  'ridgeline-new': [5.96, 54940],
};

const marked = (picture: string): DemoChange['marked'] => {
  const mark = MARKS[picture];
  return mark && { image: `/demo/${picture}-marked.png`, percent: mark[0], pixels: mark[1] };
};

/** Waits to be found: the first check of Ridgeline in a visit reports this. */
export const HIDDEN_CHANGE: DemoChange = {
  ...change(
    0,
    'HIGH',
    'The Studio plan went from $39 to $35. There is a new Agency plan for $79. The main title now speaks to customers.',
    same(`Ridgeline\n${NAV}`),
    removed('Roadmaps that explain themselves'),
    added('Roadmaps your customers will read'),
    same('Share plans customers can actually read.\nSolo\n$9\nStudio'),
    removed('$39'),
    added('$35'),
    same('monthly'),
    added('Agency\n$79\nmonthly'),
  ),
  marked: marked('ridgeline-new'),
};
const HIDDEN_PRICES = { Solo: 9, Studio: 35, Agency: 79 };

const toPlans = (competitorId: string, prices: Record<string, number>): PricingPlan[] =>
  Object.entries(prices).map(([name, price]) => ({
    id: `${competitorId}-${name}`,
    competitorId,
    name,
    price: `$${price}`,
    period: 'monthly',
    features: JSON.stringify(COMPANIES[competitorId].features[name]),
    updatedAt: hoursAgo(night(0)),
  }));

const toRecord = (prices: Record<string, number>, recordedAt: string): PriceRecord => ({
  recordedAt,
  plans: Object.entries(prices).map(([name, price]) => ({ name, price: `$${price}`, period: 'monthly' })),
});

export const RIDGELINE_NEW_PLANS = toPlans('ridgeline', HIDDEN_PRICES);
export const ridgelineNewRecord = (recordedAt: string) => toRecord(HIDDEN_PRICES, recordedAt);

export type DemoState = {
  competitors: Competitor[];
  snapshots: Record<string, Snapshot[]>;
  changes: Record<string, Change[]>;
  plans: Record<string, PricingPlan[]>;
  priceHistory: Record<string, PriceRecord[]>;
  alerts: Alert[];
  details: Record<string, DemoChange>;
  ownCompany: OwnCompany;
  watchWords: WatchWord[];
};

export function toChange(id: string, competitorId: string, source: DemoChange, detectedAt: string, oldSnapshotId: string, newSnapshotId: string): Change {
  return {
    id,
    oldSnapshotId,
    newSnapshotId,
    hasChanges: true,
    diffSummary: null,
    detectedAt,
    aiSummary: { id: `${id}-summary`, analysis: source.analysis, significance: source.significance, createdAt: detectedAt },
  };
}

export function toAlert(change: Change, competitor: Competitor, isRead: boolean): Alert {
  return {
    id: `alert-${change.id}`,
    competitorId: competitor.id,
    changeId: change.id,
    title: competitor.url,
    message: change.aiSummary?.analysis ?? '',
    significance: change.aiSummary?.significance ?? 'MEDIUM',
    isRead,
    createdAt: change.detectedAt,
    competitor,
  };
}

/** A watch word is a whole word that is on only one side of the change. */
export function mentionsIn(source: DemoChange, word: string): { appeared: boolean } | null {
  const isIn = (side: 'added' | 'removed') => {
    const text = source.chunks.filter((c) => c[side] || (!c.added && !c.removed)).map((c) => c.value).join(' ');
    return ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `.includes(` ${word.toLowerCase()} `);
  };
  const [is, was] = [isIn('added'), isIn('removed')];
  return is === was ? null : { appeared: is };
}

export function createDemoState(): DemoState {
  const state: DemoState = {
    competitors: DEMO_IDS.map((id, i) => ({ id, url: `https://${id}.example`, createdAt: hoursAgo(night(NIGHTS) - i) })),
    snapshots: {},
    changes: {},
    plans: {},
    priceHistory: {},
    alerts: [],
    details: {},
    ownCompany: { name: 'Fieldnote', price: '$13', features: ['Boards', 'Guest access', 'Timelines'] },
    watchWords: ['free trial', 'Agency'].map((word) => ({ id: word, word, createdAt: hoursAgo(night(NIGHTS)) })),
  };

  for (const competitor of state.competitors) {
    const { id } = competitor;
    const { title, changes, prices, failedNight } = COMPANIES[id];
    // There is a picture of the page after each of the last three changes, and one from before them
    const pictured = changes.slice(0, 3);
    const until = changes[3]?.daysAgo ?? NIGHTS;

    state.snapshots[id] = Array.from({ length: NIGHTS }, (_, days) => ({
      id: `${id}-${days}`,
      url: competitor.url,
      pageTitle: title,
      status: days === failedNight ? 'FAILED' : 'SUCCESS',
      capturedAt: hoursAgo(night(days)),
      screenshotUrl: days <= until ? `/demo/${id}-${pictured.filter((c) => c.daysAgo < days).length}.png` : null,
    }));

    state.changes[id] = changes.map((source, i) => {
      const result = toChange(`${id}-change-${source.daysAgo}`, id, source, hoursAgo(night(source.daysAgo)), `${id}-${source.daysAgo + 1}`, `${id}-${source.daysAgo}`);
      state.details[result.id] = { ...source, marked: marked(`${id}-${i}`) };
      if (source.significance !== 'LOW') state.alerts.push(toAlert(result, competitor, source.daysAgo > 0));
      return result;
    });

    state.plans[id] = toPlans(id, prices[0].plans);
    state.priceHistory[id] = [...prices].reverse().map((p) => toRecord(p.plans, hoursAgo(night(p.daysAgo))));
  }

  state.alerts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return state;
}
