'use client';

import React, { useState, useEffect } from 'react';
import type { WebhookConfig } from '@/types';
import { fetchWebhookConfig, updateWebhookConfig, triggerTestWebhook } from '@/lib/api';
import {
  Stack,
  Group,
  Heading,
  Text,
  Badge,
  Button,
  IconButton,
  Icon,
  Spinner,
  toast,
} from '@xenon-kit/web';
import {
  X,
  Sliders,
  PaperPlaneTilt,
  Check,
  ShieldCheck,
  ChatCircleDots,
  Broadcast,
} from '@phosphor-icons/react';

interface IntegrationsModalProps {
  open: boolean;
  onClose: () => void;
}

export function IntegrationsModal({ open, onClose }: IntegrationsModalProps) {
  const [config, setConfig] = useState<WebhookConfig>({
    slackWebhookUrl: '',
    discordWebhookUrl: '',
    minSeverity: 'HIGH',
    slackEnabled: false,
    discordEnabled: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingSlack, setTestingSlack] = useState(false);
  const [testingDiscord, setTestingDiscord] = useState(false);

  useEffect(() => {
    if (!open) return;

    let active = true;
    fetchWebhookConfig()
      .then((data) => {
        if (active) {
          setConfig(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          toast.error('Failed to load webhook configuration', {
            description: 'Could not fetch current integration settings from backend.',
          });
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await updateWebhookConfig(config);
      setConfig(updated);
      toast.success('Integrations Saved', {
        description: 'Webhook channels and alert thresholds updated successfully.',
      });
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Please check URL formatting and try again.';
      toast.error('Failed to save settings', {
        description: message,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestSlack = async () => {
    if (!config.slackWebhookUrl.trim()) {
      toast.error('Missing URL', { description: 'Please enter a Slack Webhook URL first.' });
      return;
    }
    setTestingSlack(true);
    try {
      const res = await triggerTestWebhook('slack', config.slackWebhookUrl);
      toast.success('Slack Alert Sent!', {
        description: res.message || 'Check your Slack channel for the test notification.',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Ensure the incoming webhook URL is valid and active.';
      toast.error('Slack Connection Failed', {
        description: message,
      });
    } finally {
      setTestingSlack(false);
    }
  };

  const handleTestDiscord = async () => {
    if (!config.discordWebhookUrl.trim()) {
      toast.error('Missing URL', { description: 'Please enter a Discord Webhook URL first.' });
      return;
    }
    setTestingDiscord(true);
    try {
      const res = await triggerTestWebhook('discord', config.discordWebhookUrl);
      toast.success('Discord Alert Sent!', {
        description: res.message || 'Check your Discord channel for the test notification.',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Ensure the incoming webhook URL is valid and active.';
      toast.error('Discord Connection Failed', {
        description: message,
      });
    } finally {
      setTestingDiscord(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
      }}
      onClick={onClose}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '640px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: 'var(--x-surface)',
          border: '1px solid var(--x-border)',
          borderRadius: 'var(--x-radius)',
          overflow: 'hidden',
          boxShadow: '0 24px 48px rgba(0, 0, 0, 0.4)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '20px 24px',
            borderBottom: '1px solid var(--x-border)',
            backgroundColor: 'var(--x-surface-2)',
          }}
        >
          <Group justify="space-between" align="center">
            <Group gap={12} align="center">
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: 'var(--x-radius)',
                  border: '1px solid var(--x-border)',
                  backgroundColor: 'var(--x-surface-1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--x-accent)',
                }}
              >
                <Icon size="md">
                  <Broadcast weight="thin" />
                </Icon>
              </div>
              <div>
                <Heading level={2} styleKey="title3" weight={300}>
                  Alert Channels & Integrations
                </Heading>
                <Text styleKey="caption2" weight={300} style={{ color: 'var(--x-text-muted)', marginTop: '2px' }}>
                  Dispatch autonomous push notifications to Slack & Discord when competitor shifts occur.
                </Text>
              </div>
            </Group>

            <IconButton
              variant="ghost"
              size="sm"
              aria-label="Close dialog"
              onClick={onClose}
            >
              <Icon size="sm">
                <X weight="thin" />
              </Icon>
            </IconButton>
          </Group>
        </div>

        {/* Modal Body */}
        <div
          style={{
            padding: '24px',
            overflowY: 'auto',
            maxHeight: 'calc(90vh - 140px)',
          }}
        >
          {loading ? (
            <Group justify="center" align="center" gap={12} style={{ padding: '48px 0' }}>
              <Spinner size="md" />
              <Text styleKey="callout" weight={300} style={{ color: 'var(--x-text-muted)' }}>
                Loading integration settings...
              </Text>
            </Group>
          ) : (
            <Stack gap={24}>
              {/* SECTION 1: SLACK INTEGRATION */}
              <div
                style={{
                  padding: '16px',
                  borderRadius: 'var(--x-radius)',
                  border: '1px solid var(--x-border)',
                  backgroundColor: 'var(--x-surface-1)',
                }}
              >
                <Stack gap={12}>
                  <Group justify="space-between" align="center">
                    <Group gap={8} align="center">
                      <Icon size="sm" style={{ color: 'var(--x-accent)' }}>
                        <ChatCircleDots weight="thin" />
                      </Icon>
                      <Text styleKey="callout" weight={400}>
                        Slack Channel Webhook
                      </Text>
                    </Group>
                    <Badge
                      variant="subtle"
                      tone={config.slackEnabled && config.slackWebhookUrl ? 'accent' : 'neutral'}
                      size="sm"
                    >
                      {config.slackEnabled && config.slackWebhookUrl ? 'Enabled' : 'Disabled'}
                    </Badge>
                  </Group>

                  <div>
                    <input
                      type="url"
                      placeholder="https://hooks.slack.com/services/T00/B00/SECRET"
                      value={config.slackWebhookUrl}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          slackWebhookUrl: e.target.value,
                          slackEnabled: e.target.value.trim() !== '' ? true : prev.slackEnabled,
                        }))
                      }
                      style={{
                        width: '100%',
                        padding: '10px 14px',
                        backgroundColor: 'var(--x-surface-2)',
                        border: '1px solid var(--x-border)',
                        borderRadius: 'var(--x-radius-sm)',
                        color: 'var(--x-text)',
                        fontSize: '13px',
                        outline: 'none',
                        fontFamily: 'monospace',
                      }}
                    />
                    <Text
                      styleKey="caption2"
                      weight={300}
                      style={{ color: 'var(--x-text-muted)', marginTop: '6px' }}
                    >
                      Paste your Slack Incoming Webhook URL to deliver formatted alert cards directly into your channel.
                    </Text>
                  </div>

                  <Group justify="space-between" align="center" style={{ paddingTop: '4px' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={config.slackEnabled}
                        onChange={(e) => setConfig((prev) => ({ ...prev, slackEnabled: e.target.checked }))}
                        style={{ accentColor: 'var(--x-accent)' }}
                      />
                      <Text styleKey="caption1" weight={300}>
                        Enable Slack alerts
                      </Text>
                    </label>

                    <Button
                      variant="outline"
                      size="sm"
                      disabled={testingSlack || !config.slackWebhookUrl.trim()}
                      onClick={handleTestSlack}
                    >
                      {testingSlack ? (
                        <Spinner size="xs" />
                      ) : (
                        <Icon size="xs">
                          <PaperPlaneTilt weight="thin" />
                        </Icon>
                      )}
                      <span>{testingSlack ? 'Sending...' : 'Send Test Alert'}</span>
                    </Button>
                  </Group>
                </Stack>
              </div>

              {/* SECTION 2: DISCORD INTEGRATION */}
              <div
                style={{
                  padding: '16px',
                  borderRadius: 'var(--x-radius)',
                  border: '1px solid var(--x-border)',
                  backgroundColor: 'var(--x-surface-1)',
                }}
              >
                <Stack gap={12}>
                  <Group justify="space-between" align="center">
                    <Group gap={8} align="center">
                      <Icon size="sm" style={{ color: 'var(--x-accent)' }}>
                        <Broadcast weight="thin" />
                      </Icon>
                      <Text styleKey="callout" weight={400}>
                        Discord Channel Webhook
                      </Text>
                    </Group>
                    <Badge
                      variant="subtle"
                      tone={config.discordEnabled && config.discordWebhookUrl ? 'accent' : 'neutral'}
                      size="sm"
                    >
                      {config.discordEnabled && config.discordWebhookUrl ? 'Enabled' : 'Disabled'}
                    </Badge>
                  </Group>

                  <div>
                    <input
                      type="url"
                      placeholder="https://discord.com/api/webhooks/123/SECRET"
                      value={config.discordWebhookUrl}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          discordWebhookUrl: e.target.value,
                          discordEnabled: e.target.value.trim() !== '' ? true : prev.discordEnabled,
                        }))
                      }
                      style={{
                        width: '100%',
                        padding: '10px 14px',
                        backgroundColor: 'var(--x-surface-2)',
                        border: '1px solid var(--x-border)',
                        borderRadius: 'var(--x-radius-sm)',
                        color: 'var(--x-text)',
                        fontSize: '13px',
                        outline: 'none',
                        fontFamily: 'monospace',
                      }}
                    />
                    <Text
                      styleKey="caption2"
                      weight={300}
                      style={{ color: 'var(--x-text-muted)', marginTop: '6px' }}
                    >
                      Paste your Discord Webhook URL from Channel Settings &gt; Integrations &gt; Webhooks.
                    </Text>
                  </div>

                  <Group justify="space-between" align="center" style={{ paddingTop: '4px' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={config.discordEnabled}
                        onChange={(e) => setConfig((prev) => ({ ...prev, discordEnabled: e.target.checked }))}
                        style={{ accentColor: 'var(--x-accent)' }}
                      />
                      <Text styleKey="caption1" weight={300}>
                        Enable Discord alerts
                      </Text>
                    </label>

                    <Button
                      variant="outline"
                      size="sm"
                      disabled={testingDiscord || !config.discordWebhookUrl.trim()}
                      onClick={handleTestDiscord}
                    >
                      {testingDiscord ? (
                        <Spinner size="xs" />
                      ) : (
                        <Icon size="xs">
                          <PaperPlaneTilt weight="thin" />
                        </Icon>
                      )}
                      <span>{testingDiscord ? 'Sending...' : 'Send Test Alert'}</span>
                    </Button>
                  </Group>
                </Stack>
              </div>

              {/* SECTION 3: SEVERITY THRESHOLD FILTER */}
              <div
                style={{
                  padding: '16px',
                  borderRadius: 'var(--x-radius)',
                  border: '1px solid var(--x-border)',
                  backgroundColor: 'var(--x-surface-1)',
                }}
              >
                <Stack gap={10}>
                  <Group gap={8} align="center">
                    <Icon size="sm" style={{ color: 'var(--x-accent)' }}>
                      <Sliders weight="thin" />
                    </Icon>
                    <Text styleKey="callout" weight={400}>
                      Minimum Notification Threshold
                    </Text>
                  </Group>
                  <Text styleKey="caption2" weight={300} style={{ color: 'var(--x-text-muted)' }}>
                    Only changes meeting or exceeding this significance level will trigger external webhooks.
                  </Text>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginTop: '4px' }}>
                    {(['HIGH', 'MEDIUM', 'LOW'] as const).map((sev) => {
                      const isSelected = config.minSeverity === sev;
                      return (
                        <button
                          key={sev}
                          type="button"
                          onClick={() => setConfig((prev) => ({ ...prev, minSeverity: sev }))}
                          style={{
                            padding: '10px 12px',
                            borderRadius: 'var(--x-radius-sm)',
                            border: isSelected ? '1px solid var(--x-accent)' : '1px solid var(--x-border)',
                            backgroundColor: isSelected ? 'var(--x-surface-2)' : 'var(--x-surface)',
                            color: isSelected ? 'var(--x-accent)' : 'var(--x-text)',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '4px',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <Group gap={6} align="center">
                            {isSelected && (
                              <Icon size="xs">
                                <Check weight="bold" />
                              </Icon>
                            )}
                            <span style={{ fontWeight: 400, fontSize: '13px' }}>{sev}</span>
                          </Group>
                          <span style={{ fontSize: '11px', color: 'var(--x-text-muted)', fontWeight: 300 }}>
                            {sev === 'HIGH' ? 'Critical only' : sev === 'MEDIUM' ? 'Noticeable shifts' : 'All updates'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </Stack>
              </div>

              {/* SECURITY NOTE */}
              <Group gap={8} align="center" style={{ color: 'var(--x-text-muted)' }}>
                <Icon size="xs">
                  <ShieldCheck weight="thin" />
                </Icon>
                <Text styleKey="caption2" weight={300}>
                  Webhook secrets are sanitized and stored securely. Payloads are verified before delivery.
                </Text>
              </Group>
            </Stack>
          )}
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: '1px solid var(--x-border)',
            backgroundColor: 'var(--x-surface-2)',
          }}
        >
          <Group justify="flex-end" gap={12} align="center">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="accent"
              size="sm"
              disabled={saving}
              onClick={handleSave}
            >
              {saving ? (
                <Spinner size="xs" />
              ) : (
                <Icon size="xs">
                  <Check weight="bold" />
                </Icon>
              )}
              <span>{saving ? 'Saving Changes...' : 'Save Configuration'}</span>
            </Button>
          </Group>
        </div>
      </div>
    </div>
  );
}
