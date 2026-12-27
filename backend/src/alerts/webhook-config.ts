import * as fs from 'node:fs';
import * as path from 'node:path';

export type MinSeverity = 'HIGH' | 'MEDIUM' | 'LOW';

export interface WebhookConfig {
  slackWebhookUrl: string;
  discordWebhookUrl: string;
  minSeverity: MinSeverity;
  slackEnabled: boolean;
  discordEnabled: boolean;
}

const CONFIG_FILE = path.resolve(process.cwd(), 'prisma', 'integrations.json');

export const minSeverityFromEnv = () => process.env.WEBHOOK_MIN_SEVERITY as MinSeverity | undefined;

/** What the environment says, for everything the settings file leaves open. */
export function defaultWebhookConfig(): WebhookConfig {
  const slackWebhookUrl = process.env.SLACK_WEBHOOK_URL || '';
  const discordWebhookUrl = process.env.DISCORD_WEBHOOK_URL || '';
  return {
    slackWebhookUrl,
    discordWebhookUrl,
    minSeverity: minSeverityFromEnv() || 'HIGH',
    slackEnabled: Boolean(slackWebhookUrl),
    discordEnabled: Boolean(discordWebhookUrl),
  };
}

/** The settings saved from the dashboard. Throws when the file exists but can't be read. */
export function readWebhookConfig(): WebhookConfig {
  const defaults = defaultWebhookConfig();
  // Tests must not depend on the settings of whoever runs them, nor change them
  if (process.env.NODE_ENV === 'test' || !fs.existsSync(CONFIG_FILE)) return defaults;

  const saved: Partial<WebhookConfig> = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
  return {
    slackWebhookUrl: saved.slackWebhookUrl ?? defaults.slackWebhookUrl,
    discordWebhookUrl: saved.discordWebhookUrl ?? defaults.discordWebhookUrl,
    minSeverity: saved.minSeverity ?? defaults.minSeverity,
    slackEnabled: saved.slackEnabled ?? Boolean(saved.slackWebhookUrl || defaults.slackWebhookUrl),
    discordEnabled: saved.discordEnabled ?? Boolean(saved.discordWebhookUrl || defaults.discordWebhookUrl),
  };
}

export function writeWebhookConfig(config: WebhookConfig): void {
  if (process.env.NODE_ENV === 'test') return;
  fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8');
}
