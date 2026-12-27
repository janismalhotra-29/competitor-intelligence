'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Bell } from '@phosphor-icons/react';
import { Impact } from '@/components/ui/Impact';
import { domainOf, timeAgo } from '@/lib/format';
import type { Alert } from '@/types';

interface AlertsMenuProps {
  alerts: Alert[];
  unreadCount: number;
  onRead: (id: string) => Promise<void>;
  onReadAll: () => Promise<void>;
  onOpenWatchWords: () => void;
  onOpenChange: (competitorId: string, changeId: string) => void;
}

export function AlertsMenu({ alerts, unreadCount, onRead, onReadAll, onOpenWatchWords, onOpenChange }: AlertsMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const openAlert = (alert: Alert) => {
    if (!alert.isRead) void onRead(alert.id);
    if (alert.changeId) onOpenChange(alert.competitorId, alert.changeId);
    setOpen(false);
  };

  return (
    <div className="alerts" ref={ref}>
      <button type="button" className="icon-btn" aria-expanded={open} aria-label={unreadCount > 0 ? `Alerts, ${unreadCount} unread` : 'Alerts'} title="Alerts" onClick={() => setOpen(!open)}>
        <Bell size={20} />
        {unreadCount > 0 && <span className="alerts-count">{unreadCount > 9 ? '9+' : unreadCount}</span>}
      </button>

      {open && (
        <div className="alerts-panel">
          <div className="alerts-head">
            <h2>Alerts</h2>
            {unreadCount > 0 && (
              <button type="button" className="link-btn" onClick={() => void onReadAll()}>
                Mark all as read
              </button>
            )}
          </div>
          {alerts.length === 0 ? (
            <p className="empty">Medium and high impact changes appear here, and so do your watch words.</p>
          ) : (
            <ul>
              {alerts.map((alert) => (
                <li key={alert.id}>
                  <button type="button" className={alert.isRead ? '' : 'is-unread'} onClick={() => openAlert(alert)}>
                    <span className="alerts-title">
                      {alert.competitor ? domainOf(alert.competitor.url) : alert.title}
                      <Impact level={alert.significance} />
                    </span>
                    <span>{alert.message}</span>
                    <span className="muted">
                      {timeAgo(alert.createdAt)}
                      {!alert.isRead && ', unread'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="alerts-foot"
            onClick={() => {
              setOpen(false);
              onOpenWatchWords();
            }}
          >
            Choose words to watch
          </button>
        </div>
      )}
    </div>
  );
}
