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
import { useCompetitors, type CheckResult } from '@/hooks/useCompetitors';
import { useOwnCompany } from '@/hooks/useOwnCompany';
import { useView } from '@/hooks/useView';
import { domainOf, plural } from '@/lib/format';
import { competitorColors } from '@/lib/insights';
import { openedAtStart, rememberStory, storyAtStart, storyStartsItself } from '@/lib/greeting';
import { storyOf } from '@/lib/story';
import type { Competitor } from '@/types';

function announce(domain: string, result: CheckResult) {
  switch (result.outcome) {
    case 'changed':
      return toast.success(`${domain} changed`, { description: 'Open it to see what is different.' });
    case 'same':
      return toast.info(`No change on ${domain}`);
    case 'first':
      return toast.success(`First snapshot of ${domain} saved`, { description: 'Later checks are compared with it.' });
    case 'pending':
      return toast.info(`${domain} was checked`, { description: 'The comparison is still running and will appear soon.' });
    case 'failed':
      return toast.error(`Couldn't check ${domain}`, { description: result.reason });
  }
}

export default function Home() {
  const { queries, mutations, setError } = useCompetitors();
  const { queries: alertQueries, mutations: alertMutations } = useAlerts();
  const { queries: ownQueries, mutations: ownMutations } = useOwnCompany();
  const [route, navigate] = useView();
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [wordsOpen, setWordsOpen] = useState(false);
  const [ownOpen, setOwnOpen] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [openCompetitorId, setOpenCompetitorId] = useState('');
  // Undecided until the opening screen was closed, or asked for
  const [introOpen, setIntroOpen] = useState<boolean | null>(null);
  const [introLeaving, setIntroLeaving] = useState(false);
  const [storyOpen, setStoryOpen] = useState(storyAtStart);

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

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  const { competitors } = queries;
  const { company } = ownQueries;

  const { ready, snapshotsMap, changesMap, pricingMap, priceHistoryMap } = queries;
  const story = useMemo(
    () => (ready ? storyOf({ competitors, snapshotsMap, changesMap, pricingMap, priceHistoryMap, company }) : null),
    [ready, competitors, snapshotsMap, changesMap, pricingMap, priceHistoryMap, company],
  );

  const openChange = (competitorId: string, changeId: string) => {
    setOpenCompetitorId(competitorId);
    void queries.loadChangeDiff(competitorId, changeId);
  };

  const check = async (competitor: Competitor) => {
    const result = await mutations.checkMutation(competitor.id);
    announce(domainOf(competitor.url), result);
    if (result.outcome === 'changed') void alertQueries.loadAlerts();
  };

  const checkById = (id: string) => {
    const competitor = competitors.find((c) => c.id === id);
    if (competitor) void check(competitor);
  };

  const checkAll = async () => {
    const found = { changed: 0, failed: 0 };
    // One at a time, to go easy on the sites and on this computer
    for (const [done, competitor] of competitors.entries()) {
      setProgress({ done, total: competitors.length });
      const { outcome } = await mutations.checkMutation(competitor.id);
      if (outcome === 'changed' || outcome === 'failed') found[outcome]++;
    }
    setProgress(null);
    const title = found.changed > 0 ? `${plural(found.changed, 'competitor')} changed` : 'No changes found';
    if (found.failed > 0) toast.warning(title, { description: `${plural(found.failed, 'check')} failed.` });
    else toast.success(title);
  };

  const add = async (url: string) => {
    const competitor = await mutations.addCompetitorMutation(url);
    setAddOpen(false);
    toast.info(`Added ${domainOf(url)}`, { description: 'Saving its first snapshot…' });
    void check(competitor);
  };

  const remove = async (id: string) => {
    navigate('overview');
    await mutations.deleteCompetitorMutation(id);
  };

  const openCompetitor = competitors.find((c) => c.id === openCompetitorId);
  const shown = route.view === 'competitor' ? competitors.find((c) => c.id === route.competitorId) : undefined;
  const isEmpty = competitors.length === 0;
  const greeting = !queries.loading && !isEmpty && (introOpen ?? openedAtStart);
  const watching = storyOpen && story !== null;

  return (
    <>
      <TopBar
        view={route.view}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        alertsMenu={
          <AlertsMenu
            alerts={alertQueries.alerts}
            unreadCount={alertQueries.unreadCount}
            onRead={alertMutations.markAsReadMutation}
            onReadAll={alertMutations.markAllAsReadMutation}
            onOpenWatchWords={() => setWordsOpen(true)}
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

        {queries.loading || (greeting && !queries.ready) ? (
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
            {route.view === 'overview' && !watching && (!greeting || introLeaving) && (
              <OverviewView
                queries={queries}
                collectingMap={mutations.collectingMap}
                adding={mutations.adding}
                company={company}
                progress={progress}
                onAdd={add}
                onOpenAdd={() => setAddOpen(true)}
                onCheck={checkById}
                onCheckAll={checkAll}
                onOpenChange={openChange}
                onOpenIntro={() => setIntroOpen(true)}
                onEditCompany={() => setOwnOpen(true)}
              />
            )}
            {route.view === 'changes' && <ChangesView competitors={competitors} snapshotsMap={queries.snapshotsMap} changesMap={queries.changesMap} onOpen={openChange} onOpenWatchWords={() => setWordsOpen(true)} />}
            {route.view === 'compare' && (
              <CompareView
                tracked={competitors}
                changesMap={queries.changesMap}
                pricingMap={queries.pricingMap}
                priceHistoryMap={queries.priceHistoryMap}
                company={company}
                onSaveCompany={ownMutations.saveMutation}
                onEditCompany={() => setOwnOpen(true)}
              />
            )}
            {route.view === 'digest' && <DigestView />}
            {route.view === 'competitor' &&
              (shown ? (
                <CompetitorView
                  key={shown.id}
                  competitor={shown}
                  snapshots={queries.snapshotsMap[shown.id] ?? []}
                  changes={queries.changesMap[shown.id] ?? []}
                  plans={queries.pricingMap[shown.id] ?? []}
                  history={queries.priceHistoryMap[shown.id] ?? []}
                  color={competitorColors(competitors)[shown.id]}
                  company={company}
                  checking={!!mutations.collectingMap[shown.id]}
                  onCheck={() => void check(shown)}
                  onDownload={() => void queries.downloadReport(shown.id, shown.url)}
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

      {greeting && queries.ready && !watching && (
        <Intro
          competitors={competitors}
          snapshotsMap={queries.snapshotsMap}
          changesMap={queries.changesMap}
          pricingMap={queries.pricingMap}
          priceHistoryMap={queries.priceHistoryMap}
          story={
            story
              ? {
                  seconds: story.seconds,
                  startsItself: introOpen === null && storyStartsItself(),
                  onWatch: () => {
                    rememberStory();
                    setStoryOpen(true);
                  },
                }
              : undefined
          }
          onLeave={() => setIntroLeaving(true)}
          onClose={() => {
            setIntroLeaving(false);
            setIntroOpen(false);
          }}
        />
      )}
      {watching && (
        <StoryPlayer
          story={story}
          onOpenCompetitor={(id) => {
            navigate(`competitor-${id}`);
            setStoryOpen(false);
            setIntroOpen(false);
          }}
          onClose={() => {
            navigate('overview');
            setStoryOpen(false);
            setIntroOpen(false);
          }}
        />
      )}
      <CommandMenu
        open={searchOpen}
        onOpenChange={setSearchOpen}
        competitors={competitors}
        onNavigate={navigate}
        onAdd={() => setAddOpen(true)}
        onCheck={checkById}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenWatchWords={() => setWordsOpen(true)}
        onEditCompany={() => setOwnOpen(true)}
      />
      {addOpen && (
        <Dialog title="Add a competitor" description="Paste their homepage or pricing page. The first check runs straight away." onClose={() => setAddOpen(false)}>
          <AddCompetitor onAdd={add} adding={mutations.adding} />
        </Dialog>
      )}
      {settingsOpen && <AlertSettings onClose={() => setSettingsOpen(false)} />}
      {wordsOpen && <WatchWords onClose={() => setWordsOpen(false)} />}
      {ownOpen && company && <OwnCompanyDialog company={company} onSave={ownMutations.saveMutation} onClose={() => setOwnOpen(false)} />}
      {(queries.diffLoading || queries.selectedDiff) && (
        <DiffDialog diff={queries.selectedDiff} domain={openCompetitor ? domainOf(openCompetitor.url) : ''} onClose={queries.closeDiffModal} />
      )}
    </>
  );
}
