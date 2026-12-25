import { useEffect, useState } from 'react';
import { fetchWebhookConfig, triggerTestWebhook, updateWebhookConfig } from '@/lib/api';
import { errorMessage } from '@/lib/format';
import type { WebhookConfig } from '@/types';

export function useWebhookConfig() {
  const [config, setConfig] = useState<WebhookConfig | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<'slack' | 'discord' | null>(null);

  useEffect(() => {
    let active = true;
    fetchWebhookConfig()
      .then((data) => active && setConfig(data))
      .catch((err: unknown) => active && setError(errorMessage(err)));
    return () => {
      active = false;
    };
  }, []);

  const saveMutation = async (next: WebhookConfig) => {
    setSaving(true);
    try {
      setConfig(await updateWebhookConfig(next));
    } finally {
      setSaving(false);
    }
  };

  const testMutation = async (provider: 'slack' | 'discord', url: string) => {
    setTesting(provider);
    try {
      return await triggerTestWebhook(provider, url);
    } finally {
      setTesting(null);
    }
  };

  return { queries: { config, error }, mutations: { setConfig, saveMutation, testMutation, saving, testing } };
}
