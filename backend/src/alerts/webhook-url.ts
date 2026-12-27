import { BadRequestException } from '@nestjs/common';

export type WebhookProvider = 'slack' | 'discord';

export const PROVIDER_LABELS = { slack: 'Slack', discord: 'Discord' } as const satisfies Record<
  WebhookProvider,
  string
>;

// Restricting hosts stops these endpoints being used to send requests to arbitrary servers
const ALLOWED_WEBHOOKS: Record<WebhookProvider, { hosts: string[]; pathPrefix: string }> = {
  slack: { hosts: ['hooks.slack.com', 'hooks.slack-gov.com'], pathPrefix: '/' },
  discord: {
    hosts: ['discord.com', 'discordapp.com', 'ptb.discord.com', 'canary.discord.com'],
    pathPrefix: '/api/',
  },
};

export function assertAllowedWebhookUrl(provider: WebhookProvider, url: string): void {
  const label = PROVIDER_LABELS[provider];
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new BadRequestException(`${label} webhook URL is not a valid URL`);
  }

  if (parsed.protocol !== 'https:') {
    throw new BadRequestException(`${label} webhook URL must start with https://`);
  }
  if (url.includes('***')) {
    throw new BadRequestException(`Paste the full ${label} webhook URL to replace the saved one`);
  }

  const { hosts, pathPrefix } = ALLOWED_WEBHOOKS[provider];
  if (!hosts.includes(parsed.host) || !parsed.pathname.startsWith(pathPrefix)) {
    throw new BadRequestException(`That is not a ${label} webhook URL (expected https://${hosts[0]}${pathPrefix}...)`);
  }
}

/** Webhook URLs are secrets: whoever has one can post. This form is safe to show and to log. */
export function maskWebhookUrl(url: string): string {
  try {
    const { protocol, host, pathname } = new URL(url);
    const [first] = pathname.split('/').filter(Boolean);
    return `${protocol}//${host}${first ? `/${first}/.../***` : '/***'}`;
  } catch {
    return 'https://***';
  }
}
