import type { Change } from '@/types';

export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url.replace(/https?:\/\//, '').split('/')[0] || url;
  }
}

export function timeAgo(date: string): string {
  const minutes = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

export function formatDay(date: string): string {
  return new Date(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
}

export function formatDateTime(date: string): string {
  return new Date(date).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Features are stored as a JSON array in a text column. */
export function parseFeatures(features?: string | null): string[] {
  if (!features) return [];
  try {
    const parsed: unknown = JSON.parse(features);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

const PERIODS: Record<string, string> = { monthly: 'a month', yearly: 'a year', 'per user/month': 'per user a month' };

export function formatPeriod(period?: string | null): string {
  return period ? (PERIODS[period.toLowerCase()] ?? period) : '';
}

export function describeChange(change: Change): string {
  return change.aiSummary?.analysis || change.diffSummary || 'The page changed.';
}

export const downloadMarkdown = (filename: string, content: string) => downloadText(filename, content, 'text/markdown');

export function downloadText(filename: string, content: string, type: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Local calendar day, used to group checks and changes. */
export function dayKey(date: string | Date): string {
  const d = new Date(date);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
