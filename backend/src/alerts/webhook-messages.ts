import type { MinSeverity } from './webhook-config.js';
import type { WebhookProvider } from './webhook-url.js';

export interface WebhookAlertPayload {
  id: string;
  title: string;
  message: string;
  significance: string;
  competitorId: string;
  changeId?: string | null;
}

export interface DigestMessage {
  title: string;
  summary: string;
  stats: string;
  highlights: string[];
}

/** The body of a request, in the form that Slack or Discord expects. */
export type WebhookBody = Record<string, unknown>;
type Messages = Record<WebhookProvider, WebhookBody>;

const RED = 'dc2626';
const AMBER = 'f59e0b';
const GREEN = '10b981';
const INDIGO = '6366f1';
const MOST_HIGHLIGHTS = 5;

type Field = { name: string; value: string; short?: boolean };

const slack = (text: string, color: string, fields: Field[]): WebhookBody => ({
  text,
  attachments: [
    {
      color: `#${color}`,
      fields: fields.map(({ name, value, short = true }) => ({ title: name, value, short })),
      ts: Math.floor(Date.now() / 1000).toString(),
    },
  ],
});

const discord = (title: string, description: string, color: string, fields: Field[]): WebhookBody => ({
  embeds: [
    {
      title,
      description,
      color: parseInt(color, 16),
      fields: fields.map(({ name, value, short = true }) => ({ name, value, inline: short })),
      timestamp: new Date().toISOString(),
    },
  ],
});

export function alertMessages({ id, title, message, significance }: WebhookAlertPayload): Messages {
  const color = significance === 'HIGH' ? RED : AMBER;
  const fields = [
    { name: 'Severity', value: significance },
    { name: 'Alert ID', value: id },
  ];
  return {
    slack: slack(`🚨 *[${significance} SEVERITY]* ${title}\n${message}`, color, fields),
    discord: discord(`🚨 [${significance}] ${title}`, message, color, fields),
  };
}

export function digestMessages({ title, summary, stats, highlights }: DigestMessage): Messages {
  const list =
    highlights.length > 0
      ? highlights
          .slice(0, MOST_HIGHLIGHTS)
          .map((highlight) => `• ${highlight}`)
          .join('\n')
      : '• No major shifts detected during this window.';
  const fields = [{ name: 'Period Snapshot', value: stats, short: false }];
  return {
    slack: slack(`📑 *${title}*\n${summary}\n\n*Key Highlights:*\n${list}`, INDIGO, fields),
    discord: discord(`📑 ${title}`, `${summary}\n\n**Key Highlights:**\n${list}`, INDIGO, fields),
  };
}

export function testMessages(minSeverity: MinSeverity): Messages {
  const severity = { name: 'Min Severity', value: minSeverity };
  return {
    slack: slack(
      '🧪 *[Competitor Intelligence]* Test alert connection verified!\nReal-time competitor updates will be delivered to this Slack channel.',
      GREEN,
      [{ name: 'Status', value: 'Active & Connected' }, severity],
    ),
    discord: discord(
      '🧪 [Competitor Intelligence] Test Alert Connected',
      'Your Discord webhook integration is functioning properly! Real-time alerts will appear here.',
      GREEN,
      [{ name: 'Status', value: 'Connected ✅' }, severity],
    ),
  };
}
