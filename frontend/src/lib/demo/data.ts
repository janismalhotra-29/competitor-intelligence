import type { Alert, Change, Competitor, DiffChunk, PricingPlan, Snapshot } from '@/types';

/** Invented companies on .example addresses, which can never be real websites. */

const HOUR_MS = 60 * 60 * 1000;
const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR_MS).toISOString();
/** The nightly check, `days` nights back. */
const night = (days: number) => 9 + days * 24;

export const DEMO_IDS = ['northbeam', 'kaam', 'ridgeline'] as const;
type DemoId = (typeof DEMO_IDS)[number];

type DemoChange = {
  daysAgo: number;
  significance: 'HIGH' | 'MEDIUM' | 'LOW';
  analysis: string;
  chunks: DiffChunk[];
  /** Percentage of the screenshot that differs. Only the newest change has screenshots. */
  marked?: { percent: number; pixels: number };
};

const same = (value: string): DiffChunk => ({ value, added: false, removed: false });
const added = (value: string): DiffChunk => ({ value, added: true, removed: false });
const removed = (value: string): DiffChunk => ({ value, added: false, removed: true });

const HISTORY: Record<DemoId, { nights: number; failedNight?: number; title: string; changes: DemoChange[] }> = {
  northbeam: {
    nights: 27,
    title: 'Northbeam Tasks',
    changes: [
      {
        daysAgo: 0,
        significance: 'HIGH',
        analysis:
          'Team rose from $12 to $15 per person and Business from $24 to $29. The Free plan now covers 3 people instead of 5. The headline now leads with AI.',
        marked: { percent: 2.6, pixels: 24006 },
        chunks: [
          same('Northbeam Tasks\nProduct\nPricing\nCustomers\nStart free\n'),
          removed('Project planning your whole team will use\nBoards, timelines and docs in one place.\n'),
          added('Project planning with AI built in\nBoards, timelines, docs and an assistant that writes the update for you.\n'),
          same('Free\n$0\n'),
          removed('Up to 5 people\n'),
          added('Up to 3 people\n'),
          same('Team\n'),
          removed('$12\n'),
          added('$15\n'),
          same('per person, monthly\nBusiness\n'),
          removed('$24\n'),
          added('$29\n'),
          same('per person, monthly\n'),
        ],
      },
      {
        daysAgo: 5,
        significance: 'LOW',
        analysis: 'Added a customer count to the homepage.',
        chunks: [same('Business\n$24\nper person, monthly\n'), added('Trusted by 4,000 teams\n'), same('Security\nStatus\nCareers\nContact\n')],
      },
      {
        daysAgo: 19,
        significance: 'MEDIUM',
        analysis: 'The free trial is now 30 days instead of 14.',
        chunks: [same('Try every feature\n'), removed('Free for 14 days\n'), added('Free for 30 days\n'), same('No card needed\n')],
      },
      {
        daysAgo: 24,
        significance: 'LOW',
        analysis: 'A new customer quote replaced the old one.',
        chunks: [same('What teams say\n'), removed('“It replaced three tools for us.”\n'), added('“We plan a quarter in one afternoon.”\n'), same('Read more stories\n')],
      },
    ],
  },
  kaam: {
    nights: 23,
    failedNight: 5,
    title: 'Kaam',
    changes: [
      {
        daysAgo: 2,
        significance: 'MEDIUM',
        analysis: 'The subheading now mentions Hindi support alongside WhatsApp reminders.',
        marked: { percent: 0.19, pixels: 1792 },
        chunks: [
          same('Kaam\nProduct\nPricing\nCustomers\nStart free\nWork management for growing Indian teams\n'),
          removed('GST-ready billing and WhatsApp reminders.\n'),
          added('GST-ready billing, WhatsApp reminders and Hindi support.\n'),
          same('Starter\n₹499\nper month\nGrowth\n₹1,499\nper month\n'),
        ],
      },
      {
        daysAgo: 14,
        significance: 'HIGH',
        analysis: 'The Growth plan rose from ₹1,299 to ₹1,499 a month.',
        chunks: [same('Starter\n₹499\nper month\nGrowth\n'), removed('₹1,299\n'), added('₹1,499\n'), same('per month\n')],
      },
      {
        daysAgo: 21,
        significance: 'LOW',
        analysis: 'Added a careers link to the footer.',
        chunks: [same('About\nBlog\n'), added('Careers\n'), same('Contact\n')],
      },
    ],
  },
  ridgeline: { nights: 12, title: 'Ridgeline', changes: [] },
};

/** Waits to be found: the first check of Ridgeline in a visit reports this. */
export const HIDDEN_CHANGE: DemoChange = {
  daysAgo: 0,
  significance: 'HIGH',
  analysis: 'Studio dropped from $39 to $35, and a new Agency plan appeared at $79. The headline now speaks to customers.',
  marked: { percent: 1.98, pixels: 18226 },
  chunks: [
    same('Ridgeline\nProduct\nPricing\nCustomers\nStart free\n'),
    removed('Roadmaps that explain themselves\n'),
    added('Roadmaps your customers will read\n'),
    same('Share plans customers can actually read.\nSolo\n$9\nmonthly\nStudio\n'),
    removed('$39\n'),
    added('$35\n'),
    same('monthly\n'),
    added('Agency\n$79\nmonthly\n'),
  ],
};

const plan = (competitorId: DemoId, name: string, price: string, features: string[]): PricingPlan => ({
  id: `${competitorId}-${name}`,
  competitorId,
  name,
  price,
  period: 'monthly',
  features: JSON.stringify(features),
  updatedAt: hoursAgo(night(0)),
});

export const RIDGELINE_NEW_PLANS = [
  plan('ridgeline', 'Solo', '$9', ['Roadmaps']),
  plan('ridgeline', 'Studio', '$35', ['Roadmaps', 'Guest access']),
  plan('ridgeline', 'Agency', '$79', ['Roadmaps', 'Guest access', 'Client workspaces']),
];

const image = (id: string, version: 'before' | 'after' | 'marked') => `/demo/${id}-${version}.png`;

export type DemoState = {
  competitors: Competitor[];
  snapshots: Record<string, Snapshot[]>;
  changes: Record<string, Change[]>;
  plans: Record<string, PricingPlan[]>;
  alerts: Alert[];
  details: Record<string, DemoChange>;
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

export function createDemoState(): DemoState {
  const state: DemoState = {
    competitors: DEMO_IDS.map((id) => ({ id, url: `https://${id}.example`, createdAt: hoursAgo(night(HISTORY[id].nights)) })),
    snapshots: {},
    changes: {},
    plans: {
      northbeam: [
        plan('northbeam', 'Free', '$0', ['Boards']),
        plan('northbeam', 'Team', '$15', ['Boards', 'Timelines', 'AI assistant', 'Guest access']),
        plan('northbeam', 'Business', '$29', ['Boards', 'Timelines', 'AI assistant', 'Guest access', 'Single sign-on', 'Audit log']),
      ],
      kaam: [
        plan('kaam', 'Starter', '₹499', ['Boards', 'GST billing']),
        plan('kaam', 'Growth', '₹1,499', ['Boards', 'GST billing', 'WhatsApp reminders', 'Guest access']),
      ],
      ridgeline: [plan('ridgeline', 'Solo', '$9', ['Roadmaps']), plan('ridgeline', 'Studio', '$39', ['Roadmaps', 'Guest access'])],
    },
    alerts: [],
    details: {},
  };

  for (const competitor of state.competitors) {
    const id = competitor.id as DemoId;
    const { nights, failedNight, title, changes } = HISTORY[id];
    const newest = changes[0]?.daysAgo;

    state.snapshots[id] = Array.from({ length: nights }, (_, days) => ({
      id: `${id}-${days}`,
      url: competitor.url,
      pageTitle: title,
      status: days === failedNight ? 'FAILED' : 'SUCCESS',
      capturedAt: hoursAgo(night(days)),
      screenshotUrl:
        days === failedNight
          ? null
          : newest === undefined
            ? image(id, 'before')
            : days <= newest
              ? image(id, 'after')
              : days === newest + 1
                ? image(id, 'before')
                : null,
    }));

    state.changes[id] = changes.map((source) => {
      const change = toChange(`${id}-change-${source.daysAgo}`, id, source, hoursAgo(night(source.daysAgo)), `${id}-${source.daysAgo + 1}`, `${id}-${source.daysAgo}`);
      state.details[change.id] = source;
      if (source.significance !== 'LOW') state.alerts.push(toAlert(change, competitor, source.daysAgo > 0));
      return change;
    });
  }

  state.alerts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return state;
}
