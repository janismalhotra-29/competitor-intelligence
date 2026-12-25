'use client';

import { useState, useEffect } from 'react';
import {
  GlassBar,
  Stack,
  Group,
  Heading,
  Text,
  Badge,
  Icon,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Surface,
} from '@xenon-kit/web';
import {
  Lightning,
  Globe,
  GitDiff,
  CurrencyDollar,
  Bell,
  MagnifyingGlass,
  Broadcast,
  Newspaper,
} from '@phosphor-icons/react';
import { EasyCompetitorFeed } from '@/components/dashboard/EasyCompetitorFeed';
import { AlertsDropdown } from '@/components/alerts/AlertsDropdown';
import { SnapshotDiffModal } from '@/components/changes/SnapshotDiffModal';
import { MetricsRibbon } from '@/components/dashboard/MetricsRibbon';
import { CommandPaletteModal } from '@/components/dashboard/CommandPaletteModal';
import { VisualDiffGallery } from '@/components/diffs/VisualDiffGallery';
import { PricingMatrix } from '@/components/pricing/PricingMatrix';
import { AlertsTrail } from '@/components/alerts/AlertsTrail';
import { CompetitiveBattlecard } from '@/components/battlecard/CompetitiveBattlecard';
import { ExecutiveDigest } from '@/components/digest/ExecutiveDigest';
import { IntegrationsModal } from '@/components/integrations/IntegrationsModal';
import { useCompetitors } from '@/hooks/useCompetitors';
import { useAlerts } from '@/hooks/useAlerts';

export default function Home() {
  const { queries, mutations } = useCompetitors();
  const { queries: alertQueries, mutations: alertMutations } = useAlerts();

  const [activeTab, setActiveTab] = useState('competitors');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [integrationsOpen, setIntegrationsOpen] = useState(false);

  // Global Keyboard Shortcuts (⌘K / Ctrl+K for Palette, ⌘I / Ctrl+I for Integrations)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setIntegrationsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleFocusAdd = () => {
    setActiveTab('competitors');
    setTimeout(() => {
      const input = document.getElementById('competitor-url-input');
      if (input) input.focus();
    }, 150);
  };

  // Compute aggregate statistics for the Metrics Ribbon
  const totalSnapshots = Object.values(queries.snapshotsMap).reduce((acc, s) => acc + s.length, 0);
  const totalChanges = Object.values(queries.changesMap).reduce(
    (acc, changes) => acc + changes.filter((c) => c.hasChanges).length,
    0,
  );
  const totalPricingPlans = Object.values(queries.pricingMap).reduce((acc, p) => acc + p.length, 0);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--x-bg)', color: 'var(--x-text)' }}>
      {/* Top Floating GlassBar Navigation */}
      <GlassBar
        sticky
        bordered
        maxWidth="920px"
        brand={
          <Group gap={12} align="center">
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: 'var(--x-radius)',
                border: '1px solid var(--x-border)',
                backgroundColor: 'var(--x-surface-2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--x-accent)',
              }}
            >
              <Icon size="sm">
                <Lightning weight="thin" />
              </Icon>
            </div>
            <div>
              <Group gap={8} align="center">
                <Text styleKey="headline" weight={300}>
                  Competitor Intelligence
                </Text>
                <Badge variant="subtle" tone="accent" size="sm">
                  v1.2 Xenon
                </Badge>
              </Group>
            </div>
          </Group>
        }
      >
        <Group gap={16} align="center">
          {/* Fast Search Pill Button for Command Palette */}
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 12px',
              backgroundColor: 'var(--x-surface-1)',
              border: '1px solid var(--x-border)',
              borderRadius: 'var(--x-radius)',
              color: 'var(--x-text-muted)',
              cursor: 'pointer',
              fontSize: '13px',
              transition: 'border-color 0.15s ease',
            }}
          >
            <Icon size="sm">
              <MagnifyingGlass weight="thin" />
            </Icon>
            <span>Search or command...</span>
            <span
              style={{
                fontSize: '11px',
                padding: '2px 6px',
                borderRadius: 'var(--x-radius-sm)',
                backgroundColor: 'var(--x-surface-2)',
                border: '1px solid var(--x-border)',
                color: 'var(--x-text-muted)',
              }}
            >
              ⌘K
            </span>
          </button>

          {/* Webhook Integrations Button */}
          <button
            type="button"
            onClick={() => setIntegrationsOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              backgroundColor: 'var(--x-surface-1)',
              border: '1px solid var(--x-border)',
              borderRadius: 'var(--x-radius)',
              color: 'var(--x-text)',
              cursor: 'pointer',
              fontSize: '13px',
              transition: 'border-color 0.15s ease',
            }}
            title="Configure Slack & Discord Alert Webhooks (⌘I)"
          >
            <Icon size="sm" style={{ color: 'var(--x-accent)' }}>
              <Broadcast weight="thin" />
            </Icon>
            <span>Integrations</span>
          </button>

          {/* Realtime Live Status Pill */}
          <Badge variant="subtle" tone="accent" size="sm">
            <Group gap={6} align="center">
              <span
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  backgroundColor: 'var(--x-accent)',
                  display: 'inline-block',
                }}
              />
              <span>Live Engine</span>
            </Group>
          </Badge>

          {/* Notification Alerts Popover */}
          <AlertsDropdown
            alerts={alertQueries.alerts}
            unreadCount={alertQueries.unreadCount}
            markAsRead={alertMutations.markAsReadMutation}
            markAllAsRead={alertMutations.markAllAsReadMutation}
          />
        </Group>
      </GlassBar>

      {/* Main Content Area */}
      <main style={{ maxWidth: '920px', margin: '0 auto', padding: '40px 24px 80px 24px' }}>
        <Stack gap={28}>
          {/* Hero Header with Market Category */}
          <Stack gap={6}>
            <Group gap={10} align="center" wrap="wrap">
              <Heading level={1} styleKey="title1" weight={300} style={{ letterSpacing: '-0.02em' }}>
                Competitor Intelligence
              </Heading>
              <Badge variant="subtle" tone="accent" size="sm">
                Project Management & SaaS Market
              </Badge>
            </Group>
            <Text styleKey="callout" weight={300} style={{ color: 'var(--x-text-muted)', maxWidth: '680px' }}>
              Automated 24/7 market monitoring tracking rivals (Linear, Asana, Trello). Detects when competitors change pricing, update homepage copy, or introduce new features.
            </Text>
          </Stack>

          {/* How It Works Guided Walkthrough */}
          <Surface
            variant="default"
            padding={16}
            style={{
              borderRadius: 'var(--x-radius)',
              border: '1px solid var(--x-border)',
              backgroundColor: 'var(--x-surface-1)',
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '16px',
              }}
            >
              <Group gap={10} align="flex-start">
                <div
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--x-surface-2)',
                    border: '1px solid var(--x-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '12px',
                    color: 'var(--x-accent)',
                    flexShrink: 0,
                  }}
                >
                  1
                </div>
                <div>
                  <Text styleKey="caption1" weight={400} style={{ color: 'var(--x-text)' }}>
                    Track Competitors
                  </Text>
                  <Text styleKey="caption2" weight={300} style={{ color: 'var(--x-text-muted)', marginTop: '2px' }}>
                    Enter any competitor URL to monitor their website automatically.
                  </Text>
                </div>
              </Group>

              <Group gap={10} align="flex-start">
                <div
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--x-surface-2)',
                    border: '1px solid var(--x-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '12px',
                    color: 'var(--x-accent)',
                    flexShrink: 0,
                  }}
                >
                  2
                </div>
                <div>
                  <Text styleKey="caption1" weight={400} style={{ color: 'var(--x-text)' }}>
                    AI Change Detection
                  </Text>
                  <Text styleKey="caption2" weight={300} style={{ color: 'var(--x-text-muted)', marginTop: '2px' }}>
                    Bots capture snapshots & detect headline, copy, and price adjustments.
                  </Text>
                </div>
              </Group>

              <Group gap={10} align="flex-start">
                <div
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--x-surface-2)',
                    border: '1px solid var(--x-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '12px',
                    color: 'var(--x-accent)',
                    flexShrink: 0,
                  }}
                >
                  3
                </div>
                <div>
                  <Text styleKey="caption1" weight={400} style={{ color: 'var(--x-text)' }}>
                    Battlecard Comparison
                  </Text>
                  <Text styleKey="caption2" weight={300} style={{ color: 'var(--x-text-muted)', marginTop: '2px' }}>
                    Compare features side-by-side in the Battlecard tab & export reports.
                  </Text>
                </div>
              </Group>
            </div>
          </Surface>

          {/* Xenon Signature Metrics & Health Ribbon */}
          <MetricsRibbon
            competitorsCount={queries.competitors.length}
            totalSnapshots={totalSnapshots}
            totalChanges={totalChanges}
            totalPricingPlans={totalPricingPlans}
            isLive={true}
          />

          {/* Xenon Core Navigation Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList ariaLabel="Dashboard Sections">
              <TabsTrigger value="competitors" icon={<Globe weight="thin" />}>
                Competitors List ({queries.competitors.length})
              </TabsTrigger>
              <TabsTrigger value="battlecard" icon={<Lightning weight="thin" />}>
                Comparison Battlecard ⚡
              </TabsTrigger>
              <TabsTrigger value="diffs" icon={<GitDiff weight="thin" />}>
                Visual Changes ({totalChanges})
              </TabsTrigger>
              <TabsTrigger value="pricing" icon={<CurrencyDollar weight="thin" />}>
                Pricing Comparison
              </TabsTrigger>
              <TabsTrigger value="digest" icon={<Newspaper weight="thin" />}>
                Weekly Digest
              </TabsTrigger>
              <TabsTrigger value="alerts" icon={<Bell weight="thin" />}>
                Activity Feed ({alertQueries.unreadCount})
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: Monitored Websites Feed */}
            <TabsContent value="competitors">
              <div style={{ marginTop: '20px' }}>
                <EasyCompetitorFeed
                  competitors={queries.competitors}
                  loading={queries.loading}
                  onAddCompetitor={mutations.addCompetitorMutation}
                  adding={mutations.adding}
                  onDeleteCompetitor={mutations.deleteCompetitorMutation}
                  onTriggerCollect={mutations.triggerCollectionMutation}
                  collectingMap={mutations.collectingMap}
                  snapshotsMap={queries.snapshotsMap}
                  changesMap={queries.changesMap}
                  pricingMap={queries.pricingMap}
                  onInspectDiff={queries.loadChangeDiff}
                  onDownloadReport={queries.downloadReport}
                />
              </div>
            </TabsContent>

            {/* TAB 2: AI Competitive Battlecard & Benchmarking Engine */}
            <TabsContent value="battlecard">
              <div style={{ marginTop: '20px' }}>
                <CompetitiveBattlecard />
              </div>
            </TabsContent>

            {/* TAB 2: Visual Diffs & Heatmaps Gallery */}
            <TabsContent value="diffs">
              <div style={{ marginTop: '20px' }}>
                <VisualDiffGallery
                  competitors={queries.competitors}
                  changesMap={queries.changesMap}
                  onInspectDiff={queries.loadChangeDiff}
                  diffLoading={queries.diffLoading}
                />
              </div>
            </TabsContent>

            {/* TAB 3: Cross-Competitor Pricing Intelligence */}
            <TabsContent value="pricing">
              <div style={{ marginTop: '20px' }}>
                <PricingMatrix
                  competitors={queries.competitors}
                  pricingMap={queries.pricingMap}
                  onDownloadReport={queries.downloadReport}
                />
              </div>
            </TabsContent>

            {/* TAB 4: Weekly Executive Digest */}
            <TabsContent value="digest">
              <div style={{ marginTop: '20px' }}>
                <ExecutiveDigest />
              </div>
            </TabsContent>

            {/* TAB 5: Alerts & Audit Log */}
            <TabsContent value="alerts">
              <div style={{ marginTop: '20px' }}>
                <AlertsTrail
                  alerts={alertQueries.alerts}
                  onMarkRead={alertMutations.markAsReadMutation}
                  onMarkAllRead={alertMutations.markAllAsReadMutation}
                />
              </div>
            </TabsContent>
          </Tabs>
        </Stack>
      </main>

      {/* Floating Liquid Glass Command Palette (⌘K) */}
      <CommandPaletteModal
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
        competitors={queries.competitors}
        onSelectTab={setActiveTab}
        onFocusAdd={handleFocusAdd}
        onTriggerCollect={mutations.triggerCollectionMutation}
        onOpenIntegrations={() => setIntegrationsOpen(true)}
      />

      {/* Floating Webhook Integrations Modal (⌘I) */}
      <IntegrationsModal
        open={integrationsOpen}
        onClose={() => setIntegrationsOpen(false)}
      />

      {/* Floating Liquid Glass Visual Diff Modal */}
      {queries.selectedDiff && (
        <SnapshotDiffModal
          diffData={queries.selectedDiff}
          onClose={queries.closeDiffModal}
          loading={queries.diffLoading}
        />
      )}
    </div>
  );
}
