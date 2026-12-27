import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { errorMessage } from '../common/errors.js';
import type { UpdateWebhookConfigDto } from './dto/webhook-config.dto.js';
import {
  defaultWebhookConfig,
  minSeverityFromEnv,
  readWebhookConfig,
  writeWebhookConfig,
  type WebhookConfig,
} from './webhook-config.js';
import {
  alertMessages,
  digestMessages,
  testMessages,
  type DigestMessage,
  type WebhookAlertPayload,
  type WebhookBody,
} from './webhook-messages.js';
import { assertAllowedWebhookUrl, maskWebhookUrl, PROVIDER_LABELS, type WebhookProvider } from './webhook-url.js';

const SEVERITY_LEVELS: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1, NONE: 0 };
const REQUEST_TIMEOUT_MS = 5000;
const MAX_ATTEMPTS = 2;
const RETRY_WAIT_MS = 500;
/** Enough to recognize a repeated alert, without growing forever */
const MAX_REMEMBERED_ALERTS = 1000;

type Channel = { provider: WebhookProvider; url: string };

/** Sends alerts and reports to Slack and Discord. */
@Injectable()
export class WebhookNotifierService {
  private readonly logger = new Logger(WebhookNotifierService.name);
  private readonly recentlyDispatched = new Set<string>();
  private readonly config: WebhookConfig = this.loadConfig();

  /** The settings in use: what was saved from the dashboard, and the environment for the rest. */
  getConfig(): WebhookConfig {
    const env = defaultWebhookConfig();
    const slackWebhookUrl = this.config.slackWebhookUrl || env.slackWebhookUrl;
    const discordWebhookUrl = this.config.discordWebhookUrl || env.discordWebhookUrl;
    return {
      slackWebhookUrl,
      discordWebhookUrl,
      minSeverity: minSeverityFromEnv() || this.config.minSeverity || 'HIGH',
      slackEnabled: (this.config.slackEnabled || env.slackEnabled) && Boolean(slackWebhookUrl),
      discordEnabled: (this.config.discordEnabled || env.discordEnabled) && Boolean(discordWebhookUrl),
    };
  }

  /** The settings as the API may return them, with the secret URLs masked. */
  getPublicConfig(): WebhookConfig {
    const config = this.getConfig();
    return {
      ...config,
      slackWebhookUrl: config.slackWebhookUrl && maskWebhookUrl(config.slackWebhookUrl),
      discordWebhookUrl: config.discordWebhookUrl && maskWebhookUrl(config.discordWebhookUrl),
    };
  }

  updateConfig(dto: UpdateWebhookConfigDto): WebhookConfig {
    if (dto.slackWebhookUrl !== undefined) {
      this.config.slackWebhookUrl = this.resolveSubmittedUrl('slack', dto.slackWebhookUrl);
      if (this.config.slackWebhookUrl) this.config.slackEnabled = true;
    }
    if (dto.discordWebhookUrl !== undefined) {
      this.config.discordWebhookUrl = this.resolveSubmittedUrl('discord', dto.discordWebhookUrl);
      if (this.config.discordWebhookUrl) this.config.discordEnabled = true;
    }
    if (dto.minSeverity !== undefined) {
      this.config.minSeverity = dto.minSeverity;
      // Otherwise the environment would win over what was just chosen
      delete process.env.WEBHOOK_MIN_SEVERITY;
    }
    if (dto.slackEnabled !== undefined) this.config.slackEnabled = dto.slackEnabled;
    if (dto.discordEnabled !== undefined) this.config.discordEnabled = dto.discordEnabled;

    this.saveConfig();
    return this.getConfig();
  }

  /** Sends one message to find out whether the address works, and says why when it doesn't. */
  async sendTestWebhook(provider: WebhookProvider, customUrl = '') {
    const { minSeverity } = this.getConfig();
    const url = this.resolveSubmittedUrl(provider, customUrl) || this.savedUrl(provider);
    if (!url) {
      throw new BadRequestException(`No webhook URL configured for ${provider}. Please enter a valid URL.`);
    }
    assertAllowedWebhookUrl(provider, url);

    const label = PROVIDER_LABELS[provider];
    const timestamp = new Date().toISOString();
    try {
      await this.post(url, testMessages(minSeverity)[provider]);
      this.logger.log(`Test notification received by ${label} (${maskWebhookUrl(url)})`);
    } catch (error) {
      this.logger.error(`Test webhook to ${label} failed: ${errorMessage(error)}`);
      throw new BadRequestException(`Failed to connect to ${label}: ${errorMessage(error)}`);
    }
    return { success: true, provider, message: `${label} test alert dispatched successfully!`, timestamp };
  }

  /** Sends an alert that is important enough and wasn't sent before. Never throws; failures are only logged. */
  async notifyAlert(alert: WebhookAlertPayload): Promise<void> {
    const channels = this.enabledChannels();
    if (channels.length === 0) return;

    const { minSeverity } = this.getConfig();
    const level = SEVERITY_LEVELS[alert.significance.toUpperCase()] ?? SEVERITY_LEVELS.LOW;
    const minLevel = SEVERITY_LEVELS[minSeverity.toUpperCase()] ?? SEVERITY_LEVELS.HIGH;
    if (level < minLevel) {
      this.logger.debug(`Alert ${alert.id} (${alert.significance}) is below ${minSeverity}. Not sent.`);
      return;
    }

    if (!this.rememberAlert(alert)) {
      this.logger.warn(`Alert ${alert.id} was already sent. Skipping duplicate.`);
      return;
    }

    const messages = alertMessages(alert);
    for (const { provider, url } of channels) await this.postWithRetry(provider, url, messages[provider]);
  }

  /** Sends a report to every channel. Returns only the ones that accepted it. */
  async sendDigestNotification(digest: DigestMessage): Promise<string[]> {
    const messages = digestMessages(digest);
    const notified: string[] = [];
    for (const { provider, url } of this.enabledChannels()) {
      if (await this.postWithRetry(provider, url, messages[provider])) notified.push(PROVIDER_LABELS[provider]);
    }
    return notified;
  }

  hasEnabledChannel(): boolean {
    return this.enabledChannels().length > 0;
  }

  private enabledChannels(): Channel[] {
    const config = this.getConfig();
    const channels: Channel[] = [];
    if (config.slackEnabled) channels.push({ provider: 'slack', url: config.slackWebhookUrl });
    if (config.discordEnabled) channels.push({ provider: 'discord', url: config.discordWebhookUrl });
    return channels;
  }

  private savedUrl(provider: WebhookProvider): string {
    const { slackWebhookUrl, discordWebhookUrl } = this.getConfig();
    return provider === 'slack' ? slackWebhookUrl : discordWebhookUrl;
  }

  /**
   * Turns a URL submitted by the dashboard into the real one.
   * The dashboard only ever sees the masked URL, so getting it back means "unchanged".
   */
  private resolveSubmittedUrl(provider: WebhookProvider, submitted: string): string {
    const url = submitted.trim();
    if (url === '') return '';

    const saved = this.savedUrl(provider);
    if (saved && url === maskWebhookUrl(saved)) return saved;

    assertAllowedWebhookUrl(provider, url);
    return url;
  }

  /** False when this alert is already known. */
  private rememberAlert({ id, changeId, title }: WebhookAlertPayload): boolean {
    // One change can have several alerts with different titles, such as watch words
    const key = changeId ? `change:${changeId}:${title}` : `alert:${id}`;
    if (this.recentlyDispatched.has(key)) return false;

    this.recentlyDispatched.add(key);
    if (this.recentlyDispatched.size > MAX_REMEMBERED_ALERTS) {
      const [oldest] = this.recentlyDispatched;
      this.recentlyDispatched.delete(oldest);
    }
    return true;
  }

  private async post(url: string, body: WebhookBody): Promise<void> {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }

  private async postWithRetry(provider: WebhookProvider, url: string, body: WebhookBody): Promise<boolean> {
    const target = `${PROVIDER_LABELS[provider]} (${maskWebhookUrl(url)})`;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        await this.post(url, body);
        this.logger.log(`Notification sent to ${target}`);
        return true;
      } catch (error) {
        this.logger.warn(`Attempt ${attempt}/${MAX_ATTEMPTS} to reach ${target} failed: ${errorMessage(error)}`);
        if (attempt < MAX_ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, attempt * RETRY_WAIT_MS));
      }
    }
    this.logger.error(`Gave up on ${target}`);
    return false;
  }

  private loadConfig(): WebhookConfig {
    try {
      return readWebhookConfig();
    } catch (error) {
      this.logger.warn(`Could not read the webhook settings, using the environment: ${errorMessage(error)}`);
      return defaultWebhookConfig();
    }
  }

  private saveConfig(): void {
    try {
      writeWebhookConfig(this.config);
    } catch (error) {
      this.logger.error(`Could not save the webhook settings: ${errorMessage(error)}`);
    }
  }
}
