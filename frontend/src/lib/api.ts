import type {
  Alert,
  BattlecardPayload,
  Change,
  ChangeDiffResult,
  Competitor,
  ExecutiveDigestPayload,
  ExecutiveReport,
  OwnCompany,
  PriceRecord,
  PricingPlan,
  Snapshot,
  TestWebhookResult,
  WatchWord,
  WebhookConfig,
} from '@/types';

/** NEXT_PUBLIC_DEMO=1 builds the public demo: sample data in the browser, with no backend. */
export const API_URL = process.env.NEXT_PUBLIC_DEMO === '1' ? '.' : process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3001';

async function request(path: string, init: RequestInit): Promise<Response> {
  // Written out in full so that the demo code is left out of normal builds
  if (process.env.NEXT_PUBLIC_DEMO === '1') {
    const { demoFetch } = await import('./demo/server');
    return demoFetch(path, init);
  }
  return fetch(API_URL + path, init);
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Asks the backend. When it refuses, the error has the backend's own words, as they are shown to the user. */
async function api<T>(path: string, method: Method = 'GET', body?: unknown): Promise<T> {
  const init: RequestInit = { method, cache: 'no-store' };
  if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  const res = await request(path, init);
  if (!res.ok) {
    const { message } = await res.json().catch(() => ({ message: '' }));
    throw new Error((Array.isArray(message) ? message[0] : message) || 'Something went wrong. Try again.');
  }
  return res.json();
}

const competitor = (id: string) => `/competitors/${encodeURIComponent(id)}`;

export const fetchCompetitors = () => api<Competitor[]>('/competitors');
export const addCompetitor = (url: string) => api<Competitor>('/competitors', 'POST', { url });
export const deleteCompetitor = (id: string) => api<Competitor>(competitor(id), 'DELETE');

export const collectSnapshot = (id: string) => api<Snapshot>(`${competitor(id)}/snapshots/collect`, 'POST');
export const fetchSnapshots = (id: string) => api<Snapshot[]>(`${competitor(id)}/snapshots`);
export const fetchChanges = (id: string) => api<Change[]>(`${competitor(id)}/changes`);
export const fetchChangeDiff = (id: string, changeId: string) => api<ChangeDiffResult>(`${competitor(id)}/changes/${encodeURIComponent(changeId)}/diff`);
export const fetchPricingPlans = (id: string) => api<PricingPlan[]>(`${competitor(id)}/pricing`);
export const fetchPriceHistory = (id: string) => api<PriceRecord[]>(`${competitor(id)}/price-history`);
export const fetchExecutiveReport = (id: string) => api<ExecutiveReport>(`${competitor(id)}/report`);

export const fetchAlerts = () => api<Alert[]>('/alerts');
export const markAlertAsRead = (id: string) => api<Alert>(`/alerts/${encodeURIComponent(id)}/read`, 'PATCH');
export const markAllAlertsAsRead = () => api<{ count: number }>('/alerts/read-all', 'PATCH');

export const fetchWebhookConfig = () => api<WebhookConfig>('/alerts/config');
export const updateWebhookConfig = (config: Partial<WebhookConfig>) => api<WebhookConfig>('/alerts/config', 'POST', config);
export const triggerTestWebhook = (provider: 'slack' | 'discord', webhookUrl?: string) => api<TestWebhookResult>('/alerts/test-webhook', 'POST', { provider, webhookUrl });

export const fetchBattlecard = () => api<BattlecardPayload>('/benchmark/battlecard');
export const fetchExecutiveDigest = (days: number) => api<ExecutiveDigestPayload>(`/digest?days=${days}`);
export const sendExecutiveDigest = (days: number) => api<{ dispatched: boolean; providers: string[]; message: string }>(`/digest/send?days=${days}`, 'POST');

export const fetchOwnCompany = () => api<OwnCompany>('/own-company');
export const saveOwnCompany = (company: OwnCompany) => api<OwnCompany>('/own-company', 'PUT', company);

export const fetchWatchWords = () => api<WatchWord[]>('/watch-words');
export const addWatchWord = (word: string) => api<WatchWord>('/watch-words', 'POST', { word });
export const removeWatchWord = (id: string) => api<{ id: string }>(`/watch-words/${encodeURIComponent(id)}`, 'DELETE');
