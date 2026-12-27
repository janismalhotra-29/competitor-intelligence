import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

export interface WebhookAlertPayload {
  id: string;
  title: string;
  message: string;
  significance: string;
  competitorId: string;
  changeId?: string | null;
}

export interface WebhookConfig {
  slackWebhookUrl: string;
  discordWebhookUrl: string;
  minSeverity: 'HIGH' | 'MEDIUM' | 'LOW';
  slackEnabled: boolean;
  discordEnabled: boolean;
}

type WebhookProvider = 'slack' | 'discord';

const PROVIDER_LABELS: Record<WebhookProvider, string> = { slack: 'Slack', discord: 'Discord' };

// Restricting hosts stops these endpoints being used to send requests to arbitrary servers
const ALLOWED_WEBHOOKS: Record<WebhookProvider, { hosts: string[]; pathPrefix: string }> = {
  slack: { hosts: ['hooks.slack.com', 'hooks.slack-gov.com'], pathPrefix: '/' },
  discord: {
    hosts: ['discord.com', 'discordapp.com', 'ptb.discord.com', 'canary.discord.com'],
    pathPrefix: '/api/',
  },
};

const SEVERITY_LEVELS: Record<string, number> = {
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
  NONE: 0,
};

@Injectable()
export class WebhookNotifierService {
  private readonly logger = new Logger(WebhookNotifierService.name);
  private readonly recentlyDispatched = new Set<string>();
  private readonly configFilePath: string;
  private config: WebhookConfig;

  constructor() {
    this.configFilePath = path.resolve(process.cwd(), 'prisma', 'integrations.json');
    this.config = this.loadConfigFromFile();
  }

  /**
   * Returns current active webhook configuration, dynamically considering environment variables.
   */
  getConfig(): WebhookConfig {
    const envSlack = process.env.SLACK_WEBHOOK_URL;
    const envDiscord = process.env.DISCORD_WEBHOOK_URL;
    const envMin = process.env.WEBHOOK_MIN_SEVERITY as any;

    const slackUrl = this.config.slackWebhookUrl || envSlack || '';
    const discordUrl = this.config.discordWebhookUrl || envDiscord || '';
    const minSeverity = (envMin || this.config.minSeverity || 'HIGH') as 'HIGH' | 'MEDIUM' | 'LOW';
    const slackEnabled = (this.config.slackEnabled || Boolean(envSlack)) && Boolean(slackUrl);
    const discordEnabled = (this.config.discordEnabled || Boolean(envDiscord)) && Boolean(discordUrl);

    return {
      slackWebhookUrl: slackUrl,
      discordWebhookUrl: discordUrl,
      minSeverity,
      slackEnabled,
      discordEnabled,
    };
  }

  /**
   * Configuration that is safe to return from the API: webhook URLs are secrets, so they are masked.
   */
  getPublicConfig(): WebhookConfig {
    const config = this.getConfig();
    return {
      ...config,
      slackWebhookUrl: config.slackWebhookUrl && this.maskWebhookUrl(config.slackWebhookUrl),
      discordWebhookUrl: config.discordWebhookUrl && this.maskWebhookUrl(config.discordWebhookUrl),
    };
  }

  /**
   * Turns a URL submitted by the dashboard into the real one.
   * The dashboard only ever sees the masked URL, so getting it back means "unchanged".
   */
  private resolveSubmittedUrl(provider: WebhookProvider, submitted: string): string {
    const url = submitted.trim();
    if (url === '') return '';

    const config = this.getConfig();
    const saved = provider === 'slack' ? config.slackWebhookUrl : config.discordWebhookUrl;
    if (saved && url === this.maskWebhookUrl(saved)) return saved;

    this.assertAllowedWebhookUrl(provider, url);
    return url;
  }

  private assertAllowedWebhookUrl(provider: WebhookProvider, url: string): void {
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

  /**
   * Updates and persists webhook configuration.
   */
  updateConfig(dto: {
    slackWebhookUrl?: string;
    discordWebhookUrl?: string;
    minSeverity?: 'HIGH' | 'MEDIUM' | 'LOW';
    slackEnabled?: boolean;
    discordEnabled?: boolean;
  }): WebhookConfig {
    if (dto.slackWebhookUrl !== undefined) {
      const url = this.resolveSubmittedUrl('slack', dto.slackWebhookUrl);
      this.config.slackWebhookUrl = url;
      if (url !== '') this.config.slackEnabled = true;
    }

    if (dto.discordWebhookUrl !== undefined) {
      const url = this.resolveSubmittedUrl('discord', dto.discordWebhookUrl);
      this.config.discordWebhookUrl = url;
      if (url !== '') this.config.discordEnabled = true;
    }

    if (dto.minSeverity !== undefined) {
      this.config.minSeverity = dto.minSeverity;
      delete process.env.WEBHOOK_MIN_SEVERITY;
    }

    if (dto.slackEnabled !== undefined) {
      this.config.slackEnabled = dto.slackEnabled;
    }

    if (dto.discordEnabled !== undefined) {
      this.config.discordEnabled = dto.discordEnabled;
    }

    this.saveConfigToFile();
    return this.getConfig();
  }

  /**
   * Dispatches an authentic test notification to the configured or supplied webhook.
   */
  async sendTestWebhook(
    provider: 'slack' | 'discord',
    customUrl?: string,
  ): Promise<{ success: boolean; provider: string; message: string; timestamp: string }> {
    const current = this.getConfig();
    const targetUrl =
      this.resolveSubmittedUrl(provider, customUrl ?? '') ||
      (provider === 'slack' ? current.slackWebhookUrl : current.discordWebhookUrl);

    if (!targetUrl) {
      throw new BadRequestException(`No webhook URL configured for ${provider}. Please enter a valid URL.`);
    }

    this.assertAllowedWebhookUrl(provider, targetUrl);

    const timestamp = new Date().toISOString();

    if (provider === 'slack') {
      const payload = {
        text: `🧪 *[Competitor Intelligence]* Test alert connection verified!\nReal-time competitor updates will be delivered to this Slack channel.`,
        attachments: [
          {
            color: '#10b981',
            fields: [
              { title: 'Status', value: 'Active & Connected', short: true },
              { title: 'Min Severity', value: current.minSeverity, short: true },
            ],
            ts: Math.floor(Date.now() / 1000).toString(),
          },
        ],
      };
      await this.dispatchTestPost('Slack', targetUrl, payload);
    } else {
      const payload = {
        embeds: [
          {
            title: '🧪 [Competitor Intelligence] Test Alert Connected',
            description: 'Your Discord webhook integration is functioning properly! Real-time alerts will appear here.',
            color: 0x10b981,
            fields: [
              { name: 'Status', value: 'Connected ✅', inline: true },
              { name: 'Min Severity', value: current.minSeverity, inline: true },
            ],
            timestamp,
          },
        ],
      };
      await this.dispatchTestPost('Discord', targetUrl, payload);
    }

    return {
      success: true,
      provider,
      message: `${provider === 'slack' ? 'Slack' : 'Discord'} test alert dispatched successfully!`,
      timestamp,
    };
  }

  /**
   * Dispatches external notifications (Slack/Discord) for qualifying alerts.
   * Never throws; failures are logged with masked secrets.
   */
  async notifyAlert(alert: WebhookAlertPayload): Promise<void> {
    const current = this.getConfig();
    const slackUrl = current.slackEnabled ? current.slackWebhookUrl : undefined;
    const discordUrl = current.discordEnabled ? current.discordWebhookUrl : undefined;

    if (!slackUrl && !discordUrl) {
      return;
    }

    // 1. Severity Threshold Check
    const minSeverity = current.minSeverity.toUpperCase();
    const alertLevel = SEVERITY_LEVELS[alert.significance.toUpperCase()] ?? 1;
    const minLevel = SEVERITY_LEVELS[minSeverity] ?? 3;

    if (alertLevel < minLevel) {
      this.logger.debug(
        `Alert ${alert.id} (${alert.significance}) below configured threshold (${minSeverity}). Skipping external webhook.`,
      );
      return;
    }

    // 2. Deduplication Check
    const dedupeKey = alert.changeId ? `change:${alert.changeId}:${alert.title}` : `alert:${alert.id}`;
    if (this.recentlyDispatched.has(dedupeKey)) {
      this.logger.warn(`Webhook already dispatched for ${dedupeKey}. Skipping duplicate.`);
      return;
    }
    this.recentlyDispatched.add(dedupeKey);

    // Keep deduplication set bounded
    if (this.recentlyDispatched.size > 1000) {
      const first = this.recentlyDispatched.values().next().value;
      if (first) this.recentlyDispatched.delete(first);
    }

    // 3. Dispatch to Slack if configured
    if (slackUrl) {
      await this.sendToSlack(slackUrl, alert);
    }

    // 4. Dispatch to Discord if configured
    if (discordUrl) {
      await this.sendToDiscord(discordUrl, alert);
    }
  }

  /**
   * Dispatches a formatted Executive Digest summary to all enabled webhook channels.
   * Returns only the providers that accepted the message.
   */
  async sendDigestNotification(digest: {
    title: string;
    summary: string;
    stats: string;
    highlights: string[];
  }): Promise<string[]> {
    const current = this.getConfig();
    const slackUrl = current.slackEnabled ? current.slackWebhookUrl : undefined;
    const discordUrl = current.discordEnabled ? current.discordWebhookUrl : undefined;

    const notified: string[] = [];
    const highlightsText =
      digest.highlights.length > 0
        ? digest.highlights.slice(0, 5).map((h) => `• ${h}`).join('\n')
        : '• No major shifts detected during this window.';

    if (slackUrl) {
      const payload = {
        text: `📑 *${digest.title}*\n${digest.summary}\n\n*Key Highlights:*\n${highlightsText}`,
        attachments: [
          {
            color: '#6366f1',
            fields: [{ title: 'Period Snapshot', value: digest.stats, short: false }],
            ts: Math.floor(Date.now() / 1000).toString(),
          },
        ],
      };
      if (await this.postWithRetry('Slack', slackUrl, payload)) notified.push('Slack');
    }

    if (discordUrl) {
      const payload = {
        embeds: [
          {
            title: `📑 ${digest.title}`,
            description: `${digest.summary}\n\n**Key Highlights:**\n${highlightsText}`,
            color: 0x6366f1,
            fields: [{ name: 'Period Snapshot', value: digest.stats, inline: false }],
            timestamp: new Date().toISOString(),
          },
        ],
      };
      if (await this.postWithRetry('Discord', discordUrl, payload)) notified.push('Discord');
    }

    return notified;
  }

  private async sendToSlack(webhookUrl: string, alert: WebhookAlertPayload): Promise<void> {
    const payload = {
      text: `🚨 *[${alert.significance} SEVERITY]* ${alert.title}\n${alert.message}`,
      attachments: [
        {
          color: alert.significance === 'HIGH' ? '#dc2626' : '#f59e0b',
          fields: [
            { title: 'Severity', value: alert.significance, short: true },
            { title: 'Alert ID', value: alert.id, short: true },
          ],
          ts: Math.floor(Date.now() / 1000).toString(),
        },
      ],
    };

    await this.postWithRetry('Slack', webhookUrl, payload);
  }

  private async sendToDiscord(webhookUrl: string, alert: WebhookAlertPayload): Promise<void> {
    const payload = {
      embeds: [
        {
          title: `🚨 [${alert.significance}] ${alert.title}`,
          description: alert.message,
          color: alert.significance === 'HIGH' ? 0xdc2626 : 0xf59e0b,
          fields: [
            { name: 'Severity', value: alert.significance, inline: true },
            { name: 'Alert ID', value: alert.id, inline: true },
          ],
          timestamp: new Date().toISOString(),
        },
      ],
    };

    await this.postWithRetry('Discord', webhookUrl, payload);
  }

  private async dispatchTestPost(providerName: string, webhookUrl: string, payload: Record<string, any>): Promise<void> {
    const maskedUrl = this.maskWebhookUrl(webhookUrl);
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      this.logger.log(`Test notification received by ${providerName} (${maskedUrl})`);
    } catch (err: any) {
      this.logger.error(`Test webhook to ${providerName} failed: ${err?.message}`);
      throw new BadRequestException(`Failed to connect to ${providerName}: ${err?.message}`);
    }
  }

  private async postWithRetry(
    providerName: string,
    webhookUrl: string,
    payload: Record<string, any>,
    maxRetries = 2,
  ): Promise<boolean> {
    const maskedUrl = this.maskWebhookUrl(webhookUrl);

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const response = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(5000), // 5-second strict timeout
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status} ${response.statusText}`);
        }

        this.logger.log(`Successfully dispatched ${providerName} alert notification to ${maskedUrl}`);
        return true;
      } catch (error: any) {
        this.logger.warn(
          `Failed attempt ${attempt}/${maxRetries} sending ${providerName} webhook to ${maskedUrl}: ${error?.message}`,
        );
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, attempt * 500));
        }
      }
    }

    this.logger.error(`Exhausted retries for ${providerName} webhook notification (${maskedUrl})`);
    return false;
  }

  private maskWebhookUrl(url: string): string {
    try {
      const parsed = new URL(url);
      const pathSegments = parsed.pathname.split('/').filter(Boolean);
      const maskedPath = pathSegments.length > 0 ? `/${pathSegments[0]}/.../***` : '/***';
      return `${parsed.protocol}//${parsed.host}${maskedPath}`;
    } catch {
      return 'https://***';
    }
  }

  private saveConfigToFile() {
    if (process.env.NODE_ENV === 'test') return;
    try {
      const dir = path.dirname(this.configFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.configFilePath, JSON.stringify(this.config, null, 2), 'utf-8');
    } catch (err: any) {
      this.logger.error(`Failed to persist webhook config to disk: ${err?.message}`);
    }
  }

  private loadConfigFromFile(): WebhookConfig {
    const envSlack = process.env.SLACK_WEBHOOK_URL || '';
    const envDiscord = process.env.DISCORD_WEBHOOK_URL || '';
    const envMinSeverity = (process.env.WEBHOOK_MIN_SEVERITY as any) || 'HIGH';

    const defaultConfig: WebhookConfig = {
      slackWebhookUrl: envSlack,
      discordWebhookUrl: envDiscord,
      minSeverity: envMinSeverity,
      slackEnabled: Boolean(envSlack),
      discordEnabled: Boolean(envDiscord),
    };

    if (process.env.NODE_ENV === 'test') {
      return defaultConfig;
    }

    try {
      if (fs.existsSync(this.configFilePath)) {
        const content = fs.readFileSync(this.configFilePath, 'utf-8');
        const parsed = JSON.parse(content);
        return {
          slackWebhookUrl: parsed.slackWebhookUrl ?? envSlack,
          discordWebhookUrl: parsed.discordWebhookUrl ?? envDiscord,
          minSeverity: parsed.minSeverity ?? envMinSeverity,
          slackEnabled: parsed.slackEnabled ?? Boolean(parsed.slackWebhookUrl || envSlack),
          discordEnabled: parsed.discordEnabled ?? Boolean(parsed.discordWebhookUrl || envDiscord),
        };
      }
    } catch (err: any) {
      this.logger.warn(`Could not read webhook config file, using environment defaults: ${err?.message}`);
    }

    return defaultConfig;
  }
}
