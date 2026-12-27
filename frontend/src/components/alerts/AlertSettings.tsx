'use client';

import React, { useState } from 'react';
import { toast } from '@xenon-kit/web';
import { Dialog } from '@/components/ui/Dialog';
import { Segmented } from '@/components/ui/Segmented';
import { useWebhookConfig } from '@/hooks/useWebhookConfig';
import { errorMessage } from '@/lib/format';

const CHANNELS = [
  { id: 'slack', name: 'Slack', urlKey: 'slackWebhookUrl', enabledKey: 'slackEnabled', placeholder: 'https://hooks.slack.com/services/…', help: 'In Slack: Apps, Incoming Webhooks, Add to channel.' },
  { id: 'discord', name: 'Discord', urlKey: 'discordWebhookUrl', enabledKey: 'discordEnabled', placeholder: 'https://discord.com/api/webhooks/…', help: 'In Discord: Channel settings, Integrations, Webhooks.' },
] as const;

export function AlertSettings({ onClose }: { onClose: () => void }) {
  const { queries, mutations } = useWebhookConfig();
  const { config, error } = queries;
  const { setConfig, saving, testing } = mutations;
  // Shown inside the dialog: toasts would be hidden behind it
  const [result, setResult] = useState<{ for: 'slack' | 'discord' | 'save'; ok: boolean; text: string } | null>(null);

  const save = async () => {
    if (!config) return;
    try {
      await mutations.saveMutation(config);
      toast.success('Alert settings saved');
      onClose();
    } catch (err: unknown) {
      setResult({ for: 'save', ok: false, text: `Settings weren't saved. ${errorMessage(err)}` });
    }
  };

  const test = async (id: 'slack' | 'discord', name: string, url: string) => {
    setResult(null);
    try {
      await mutations.testMutation(id, url);
      setResult({ for: id, ok: true, text: `Test sent. Look for it in your ${name} channel.` });
    } catch (err: unknown) {
      setResult({ for: id, ok: false, text: `The test wasn't sent. ${errorMessage(err)}` });
    }
  };

  return (
    <Dialog
      title="Alert settings"
      description="Send important changes and the weekly report to your team's channel."
      onClose={onClose}
      footer={
        <>
          {result?.for === 'save' && (
            <p role="alert" className="field-error">
              {result.text}
            </p>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" disabled={!config || saving} onClick={save}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      {error ? (
        <p className="empty" role="alert">Settings didn&apos;t load. Check that the backend is running, then open this again.</p>
      ) : !config ? (
        <p className="empty" role="status">Loading settings…</p>
      ) : (
        <div className="settings">
          {CHANNELS.map((channel) => {
            const url = config[channel.urlKey];
            return (
              <fieldset key={channel.id}>
                <legend>{channel.name}</legend>
                <label className="check">
                  <input type="checkbox" checked={config[channel.enabledKey]} onChange={(e) => setConfig({ ...config, [channel.enabledKey]: e.target.checked })} />
                  Send alerts to {channel.name}
                </label>
                <label htmlFor={`${channel.id}-url`}>Webhook URL</label>
                <div className="add-row">
                  <input
                    id={`${channel.id}-url`}
                    type="url"
                    autoComplete="off"
                    placeholder={channel.placeholder}
                    value={url}
                    aria-describedby={`${channel.id}-help`}
                    onChange={(e) => setConfig({ ...config, [channel.urlKey]: e.target.value, [channel.enabledKey]: e.target.value.trim() !== '' })}
                  />
                  <button type="button" className="btn" disabled={!url.trim() || testing !== null} onClick={() => test(channel.id, channel.name, url)}>
                    {testing === channel.id ? 'Sending…' : 'Send test'}
                  </button>
                </div>
                {result?.for === channel.id && (
                  <p role="status" className={result.ok ? 'field-ok' : 'field-error'}>
                    {result.text}
                  </p>
                )}
                <p id={`${channel.id}-help`} className="muted">
                  {channel.help} A saved URL is shown masked.
                </p>
              </fieldset>
            );
          })}
          <div>
            <p className="settings-label">Send an alert for</p>
            <Segmented
              label="Send an alert for"
              value={config.minSeverity === 'HIGH' ? 'HIGH' : 'MEDIUM'}
              onChange={(minSeverity) => setConfig({ ...config, minSeverity })}
              options={[
                { value: 'HIGH', label: 'Big changes only' },
                { value: 'MEDIUM', label: 'Medium and big changes' },
              ]}
            />
          </div>
        </div>
      )}
    </Dialog>
  );
}
