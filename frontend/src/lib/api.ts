/** NEXT_PUBLIC_DEMO=1 builds the public demo: sample data in the browser, with no backend. */
export const API_URL = process.env.NEXT_PUBLIC_DEMO === '1' ? '.' : process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3001';

async function request(url: string, init?: RequestInit): Promise<Response> {
  // Written out in full so that the demo code is left out of normal builds
  if (process.env.NEXT_PUBLIC_DEMO === '1') {
    const { demoFetch } = await import('./demo/server');
    return demoFetch(url.slice(API_URL.length), init);
  }
  return fetch(url, init);
}

export async function fetchCompetitors() {
  const res = await request(`${API_URL}/competitors`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch competitors');
  return res.json();
}

export async function addCompetitor(url: string) {
  const res = await request(`${API_URL}/competitors`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(Array.isArray(error.message) ? error.message[0] : error.message || 'Failed to add competitor');
  }
  return res.json();
}

export async function deleteCompetitor(id: string) {
  const res = await request(`${API_URL}/competitors/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete competitor');
  return res.json();
}

export async function triggerCollection(id: string) {
  const res = await request(`${API_URL}/competitors/${id}/snapshots/collect`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to trigger collection');
  return res.json();
}

export async function getSnapshots(id: string) {
  const res = await request(`${API_URL}/competitors/${id}/snapshots`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch snapshots');
  return res.json();
}

export async function getChanges(id: string) {
  const res = await request(`${API_URL}/competitors/${id}/changes`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch changes');
  return res.json();
}

export async function fetchAlerts(unreadOnly = false) {
  const query = unreadOnly ? '?unread=true' : '';
  const res = await request(`${API_URL}/alerts${query}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch alerts');
  return res.json();
}

export async function markAlertAsRead(id: string) {
  const res = await request(`${API_URL}/alerts/${id}/read`, {
    method: 'PATCH',
  });
  if (!res.ok) throw new Error('Failed to mark alert as read');
  return res.json();
}

export async function markAllAlertsAsRead() {
  const res = await request(`${API_URL}/alerts/read-all`, {
    method: 'PATCH',
  });
  if (!res.ok) throw new Error('Failed to mark all alerts as read');
  return res.json();
}

export async function fetchChangeDiff(competitorId: string, changeId: string) {
  const res = await request(`${API_URL}/competitors/${competitorId}/changes/${changeId}/diff`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Failed to fetch change diff');
  return res.json();
}

export async function fetchPricingPlans(competitorId: string) {
  const res = await request(`${API_URL}/competitors/${competitorId}/pricing`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Failed to fetch pricing plans');
  return res.json();
}

export async function fetchPriceHistory(competitorId: string) {
  const res = await request(`${API_URL}/competitors/${competitorId}/price-history`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch price history');
  return res.json();
}

export async function fetchExecutiveReport(competitorId: string) {
  const res = await request(`${API_URL}/competitors/${competitorId}/report`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Failed to fetch executive report');
  return res.json();
}

export async function fetchBattlecard(): Promise<import('@/types').BattlecardPayload> {
  const res = await request(`${API_URL}/benchmark/battlecard`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Failed to fetch competitive battlecard');
  return res.json();
}

export async function fetchWebhookConfig(): Promise<import('@/types').WebhookConfig> {
  const res = await request(`${API_URL}/alerts/config`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Failed to fetch webhook configuration');
  return res.json();
}

export async function updateWebhookConfig(
  config: Partial<import('@/types').WebhookConfig>,
): Promise<import('@/types').WebhookConfig> {
  const res = await request(`${API_URL}/alerts/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || 'Failed to update webhook configuration');
  }
  return res.json();
}

export async function triggerTestWebhook(
  provider: 'slack' | 'discord',
  webhookUrl?: string,
): Promise<import('@/types').TestWebhookResult> {
  const res = await request(`${API_URL}/alerts/test-webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider, webhookUrl }),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || `Failed to dispatch test notification to ${provider}`);
  }
  return res.json();
}

export async function fetchExecutiveDigest(
  days = 7,
): Promise<import('@/types').ExecutiveDigestPayload> {
  const res = await request(`${API_URL}/digest?days=${days}`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Failed to fetch executive digest');
  return res.json();
}

export async function sendExecutiveDigest(
  days = 7,
): Promise<{ dispatched: boolean; providers: string[]; message: string }> {
  const res = await request(`${API_URL}/digest/send?days=${days}`, {
    method: 'POST',
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || 'Failed to dispatch digest to webhooks');
  }
  return res.json();
}


/** For the endpoints whose own words about an error are shown to the user. */
async function answer<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await request(`${API_URL}${path}`, { cache: 'no-store', headers: { 'Content-Type': 'application/json' }, ...init });
  if (!res.ok) {
    const { message } = await res.json().catch(() => ({ message: '' }));
    throw new Error((Array.isArray(message) ? message[0] : message) || 'Something went wrong. Try again.');
  }
  return res.json();
}

export const fetchOwnCompany = () => answer<import('@/types').OwnCompany>('/own-company');
export const saveOwnCompany = (company: import('@/types').OwnCompany) =>
  answer<import('@/types').OwnCompany>('/own-company', { method: 'PUT', body: JSON.stringify(company) });

export const fetchWatchWords = () => answer<import('@/types').WatchWord[]>('/watch-words');
export const addWatchWord = (word: string) => answer<import('@/types').WatchWord>('/watch-words', { method: 'POST', body: JSON.stringify({ word }) });
export const removeWatchWord = (id: string) => answer<{ id: string }>(`/watch-words/${encodeURIComponent(id)}`, { method: 'DELETE' });
