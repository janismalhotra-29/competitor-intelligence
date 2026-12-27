import { useCallback, useState } from 'react';
import { fetchAlerts, markAlertAsRead, markAllAlertsAsRead } from '@/lib/api';
import type { Alert } from '@/types';
import { usePolling } from './usePolling';

const REFRESH_MS = 20_000;

export function useAlerts() {
  const [alerts, setAlerts] = useState<Alert[]>([]);

  // Alerts are extra: without them the dashboard still works, so a failure is not shown and simply tried again
  const loadAlerts = useCallback(() => fetchAlerts().then(setAlerts, () => {}), []);
  usePolling(loadAlerts, REFRESH_MS);

  /** Shown as read at once. When it can't be saved, the list goes back to what the backend knows. */
  const markAsRead = async (save: () => Promise<unknown>, isMarked: (alert: Alert) => boolean) => {
    setAlerts((prev) => prev.map((alert) => (isMarked(alert) ? { ...alert, isRead: true } : alert)));
    await save().catch(loadAlerts);
  };

  return {
    queries: { alerts, unreadCount: alerts.filter((alert) => !alert.isRead).length },
    mutations: {
      markAsReadMutation: (id: string) => markAsRead(() => markAlertAsRead(id), (alert) => alert.id === id),
      markAllAsReadMutation: () => markAsRead(markAllAlertsAsRead, () => true),
    },
    loadAlerts,
  };
}
