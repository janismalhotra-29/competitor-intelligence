'use client';

import { useEffect, useState } from 'react';
import { AlertSettings } from '@/components/alerts/AlertSettings';
import { AlertsMenu } from '@/components/alerts/AlertsMenu';
import { ChangesView } from '@/components/changes/ChangesView';
import { DiffDialog } from '@/components/changes/DiffDialog';
import { CompareView } from '@/components/compare/CompareView';
import { DigestView } from '@/components/digest/DigestView';
import { OverviewView } from '@/components/overview/OverviewView';
import { CommandMenu } from '@/components/shell/CommandMenu';
import { TopBar } from '@/components/shell/TopBar';
import { useAlerts } from '@/hooks/useAlerts';
import { useCompetitors } from '@/hooks/useCompetitors';
import { useView } from '@/hooks/useView';
import { domainOf } from '@/lib/format';

export default function Home() {
  const { queries, mutations, setError } = useCompetitors();
  const { queries: alertQueries, mutations: alertMutations } = useAlerts();
  const [view, setView] = useView();
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [openCompetitorId, setOpenCompetitorId] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl K is handled by CommandMenu itself
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== 'i') return;
      e.preventDefault();
      setSettingsOpen((open) => !open);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const openChange = (competitorId: string, changeId: string) => {
    setOpenCompetitorId(competitorId);
    void queries.loadChangeDiff(competitorId, changeId);
  };

  const focusAdd = () => {
    setView('overview');
    setTimeout(() => document.getElementById('competitor-url')?.focus(), 100);
  };

  const openCompetitor = queries.competitors.find((c) => c.id === openCompetitorId);
  const isEmpty = queries.competitors.length === 0;

  return (
    <>
      <TopBar
        view={view}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        alertsMenu={
          <AlertsMenu
            alerts={alertQueries.alerts}
            unreadCount={alertQueries.unreadCount}
            onRead={alertMutations.markAsReadMutation}
            onReadAll={alertMutations.markAllAsReadMutation}
            onOpenChange={openChange}
          />
        }
      />

      <main className="page">
        {queries.error && !isEmpty && (
          <div className="notice" role="alert">
            <p>{queries.error}</p>
            <button type="button" className="link-btn" onClick={() => setError('')}>
              Dismiss
            </button>
          </div>
        )}

        {queries.loading ? (
          <p className="empty" role="status">
            Loading competitors…
          </p>
        ) : queries.error === 'Failed to fetch' && isEmpty ? (
          <div className="empty-start">
            <h1>The backend isn&apos;t responding</h1>
            <p>
              Start it with <code>npm run start:dev</code> in the <code>backend</code> folder, then try again.
            </p>
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
              Try again
            </button>
          </div>
        ) : (
          <>
            {view === 'overview' && <OverviewView queries={{ ...queries, loadChangeDiff: async (c, id) => openChange(c, id) }} mutations={mutations} />}
            {view === 'changes' && <ChangesView competitors={queries.competitors} changesMap={queries.changesMap} onOpen={openChange} />}
            {view === 'compare' && <CompareView />}
            {view === 'digest' && <DigestView />}
          </>
        )}
      </main>

      <CommandMenu
        open={searchOpen}
        onOpenChange={setSearchOpen}
        competitors={queries.competitors}
        onNavigate={setView}
        onAdd={focusAdd}
        onCheck={mutations.triggerCollectionMutation}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      {settingsOpen && <AlertSettings onClose={() => setSettingsOpen(false)} />}
      {(queries.diffLoading || queries.selectedDiff) && (
        <DiffDialog diff={queries.selectedDiff} domain={openCompetitor ? domainOf(openCompetitor.url) : ''} onClose={queries.closeDiffModal} />
      )}
    </>
  );
}
