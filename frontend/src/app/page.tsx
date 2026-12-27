'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from '@xenon-kit/web';
import { AlertSettings } from '@/components/alerts/AlertSettings';
import { AlertsMenu } from '@/components/alerts/AlertsMenu';
import { WatchWords } from '@/components/alerts/WatchWords';
import { ChangesView } from '@/components/changes/ChangesView';
import { DiffDialog } from '@/components/changes/DiffDialog';
import { CompareView } from '@/components/compare/CompareView';
import { OwnCompanyDialog } from '@/components/compare/OwnCompanyDialog';
import { CompetitorView } from '@/components/competitor/CompetitorView';
import { DigestView } from '@/components/digest/DigestView';
import { Intro } from '@/components/intro/Intro';
import { AddCompetitor } from '@/components/overview/AddCompetitor';
import { OverviewView } from '@/components/overview/OverviewView';
import { CommandMenu } from '@/components/shell/CommandMenu';
import { TopBar } from '@/components/shell/TopBar';
import { StoryPlayer } from '@/components/story/StoryPlayer';
import { Dialog } from '@/components/ui/Dialog';
import { useAlerts } from '@/hooks/useAlerts';
import { useChangeDiff } from '@/hooks/useChangeDiff';
import { useChecks } from '@/hooks/useChecks';
import { useCompetitors } from '@/hooks/useCompetitors';
import { useOpening } from '@/hooks/useOpening';
import { useOwnCompany } from '@/hooks/useOwnCompany';
import { useView } from '@/hooks/useView';
import { fetchExecutiveReport } from '@/lib/api';
import { domainOf, downloadMarkdown, errorMessage } from '@/lib/format';
import { competitorColors } from '@/lib/insights';
import { storyOf } from '@/lib/story';
import type { Competitor } from '@/types';

export default function Home() {
  const { queries, mutations, setError } = useCompetitors();
  const { queries: alertQueries, mutations: alertMutations, loadAlerts } = useAlerts();
  const { queries: ownQueries, mutations: ownMutations } = useOwnCompany();
  const [route, navigate] = useView();
  const [searchOpen, setSearchOpen] = useState(false);
  const [dialog, setDialog] = useState<'settings' | 'add' | 'words' | 'own' | null>(null);
  const closeDialog = () => setDialog(null);
  const opening = useOpening();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl K is handled by CommandMenu itself
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== 'i') return;
      e.preventDefault();
      setDialog((open) => (open === 'settings' ? null : 'settings'));
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  const { competitors, ready, snapshotsMap, changesMap, pricingMap, priceHistoryMap } = queries;
  const { company } = ownQueries;
  const { check, checkAll, progress } = useChecks(competitors, mutations.checkMutation, () => void loadAlerts());
  const { opened, open, close } = useChangeDiff(setError);
  const openChange = (competitorId: string, changeId: string) => void open(competitorId, changeId);

  const story = useMemo(
    () => (ready ? storyOf({ competitors, snapshotsMap, changesMap, pricingMap, priceHistoryMap, company }) : null),
    [ready, competitors, snapshotsMap, changesMap, pricingMap, priceHistoryMap, company],
  );

  const checkById = (id: string) => {
    const competitor = competitors.find((c) => c.id === id);
    if (competitor) void check(competitor);
  };

  const downloadReport = async ({ id, url }: Competitor) => {
    try {
      const { reportMarkdown } = await fetchExecutiveReport(id);
      downloadMarkdown(`intelligence_report_${domainOf(url)}.md`, reportMarkdown);
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  };

  const add = async (url: string) => {
    const competitor = await mutations.addCompetitorMutation(url);
    closeDialog();
    toast.info(`Added ${domainOf(url)}`, { description: 'Saving its first snapshot…' });
    void check(competitor);
  };

  const remove = async (id: string) => {
    navigate('overview');
    await mutations.deleteCompetitorMutation(id);
  };

  const shown = route.view === 'competitor' ? competitors.find((c) => c.id === route.competitorId) : undefined;
  const isEmpty = competitors.length === 0;
  const greeting = !queries.loading && !isEmpty && opening.introOpen;
  const watching = opening.storyOpen && story !== null;

  return (
    <>
      <TopBar
        view={route.view}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenSettings={() => setDialog('settings')}
        alertsMenu={
          <AlertsMenu
            alerts={alertQueries.alerts}
            unreadCount={alertQueries.unreadCount}
            onRead={alertMutations.markAsReadMutation}
            onReadAll={alertMutations.markAllAsReadMutation}
            onOpenWatchWords={() => setDialog('words')}
            onOpenChange={openChange}
          />
        }
      />

      {process.env.NEXT_PUBLIC_DEMO === '1' && (
        <p className="demo-note">
          Live demo with invented companies. Try <b>Check now</b> on ridgeline.example. Nothing you do here is saved.
        </p>
      )}

      <main className="page">
        {queries.error && !isEmpty && (
          <div className="notice" role="alert">
            <p>{queries.error}</p>
            <button type="button" className="link-btn" onClick={() => setError('')}>
              Dismiss
            </button>
          </div>
        )}

        {queries.loading || (greeting && !ready) ? (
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
            {/* Waits behind the opening screen, so that only one 3D picture is drawn at a time */}
            {route.view === 'overview' && !watching && (!greeting || opening.leaving) && (
              <OverviewView
                queries={queries}
                collectingMap={mutations.collectingMap}
                adding={mutations.adding}
                company={company}
                progress={progress}
                onAdd={add}
                onOpenAdd={() => setDialog('add')}
                onCheck={checkById}
                onCheckAll={checkAll}
                onOpenChange={openChange}
                onOpenIntro={opening.openIntro}
                onEditCompany={() => setDialog('own')}
              />
            )}
            {route.view === 'changes' && <ChangesView competitors={competitors} snapshotsMap={snapshotsMap} changesMap={changesMap} onOpen={openChange} onOpenWatchWords={() => setDialog('words')} />}
            {route.view === 'compare' && (
              <CompareView
                tracked={competitors}
                changesMap={changesMap}
                pricingMap={pricingMap}
                priceHistoryMap={priceHistoryMap}
                company={company}
                onSaveCompany={ownMutations.saveMutation}
                onEditCompany={() => setDialog('own')}
              />
            )}
            {route.view === 'digest' && <DigestView />}
            {route.view === 'competitor' &&
              (shown ? (
                <CompetitorView
                  key={shown.id}
                  competitor={shown}
                  snapshots={snapshotsMap[shown.id] ?? []}
                  changes={changesMap[shown.id] ?? []}
                  plans={pricingMap[shown.id] ?? []}
                  history={priceHistoryMap[shown.id] ?? []}
                  color={competitorColors(competitors)[shown.id]}
                  company={company}
                  checking={!!mutations.collectingMap[shown.id]}
                  onCheck={() => void check(shown)}
                  onDownload={() => void downloadReport(shown)}
                  onRemove={() => void remove(shown.id)}
                  onOpenChange={openChange}
                />
              ) : (
                <p className="empty">
                  This competitor is no longer being watched. <a href="#overview">Go to the overview</a>
                </p>
              ))}
          </>
        )}
      </main>

      {greeting && ready && !watching && (
        <Intro
          competitors={competitors}
          snapshotsMap={snapshotsMap}
          changesMap={changesMap}
          pricingMap={pricingMap}
          priceHistoryMap={priceHistoryMap}
          story={story ? { seconds: story.seconds, startsItself: opening.storyStartsItself, onWatch: opening.openStory } : undefined}
          onLeave={opening.startLeaving}
          onClose={opening.finish}
        />
      )}
      {watching && (
        <StoryPlayer
          story={story}
          onOpenCompetitor={(id) => {
            navigate(`competitor-${id}`);
            opening.finish();
          }}
          onClose={() => {
            navigate('overview');
            opening.finish();
          }}
        />
      )}
      <CommandMenu
        open={searchOpen}
        onOpenChange={setSearchOpen}
        competitors={competitors}
        onNavigate={navigate}
        onAdd={() => setDialog('add')}
        onCheck={checkById}
        onOpenSettings={() => setDialog('settings')}
        onOpenWatchWords={() => setDialog('words')}
        onEditCompany={() => setDialog('own')}
      />
      {dialog === 'add' && (
        <Dialog title="Add a competitor" description="Paste their homepage or pricing page. The first check runs straight away." onClose={closeDialog}>
          <AddCompetitor onAdd={add} adding={mutations.adding} />
        </Dialog>
      )}
      {dialog === 'settings' && <AlertSettings onClose={closeDialog} />}
      {dialog === 'words' && <WatchWords onClose={closeDialog} />}
      {dialog === 'own' && company && <OwnCompanyDialog company={company} onSave={ownMutations.saveMutation} onClose={closeDialog} />}
      {opened && <DiffDialog diff={opened.diff} domain={domainOf(competitors.find((c) => c.id === opened.competitorId)?.url ?? '')} onClose={close} />}
    </>
  );
}
