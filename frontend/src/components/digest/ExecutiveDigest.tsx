'use client';

import React, { useState, useEffect } from 'react';
import type { ExecutiveDigestPayload } from '@/types';
import { fetchExecutiveDigest, sendExecutiveDigest } from '@/lib/api';
import {
  Surface,
  Group,
  Stack,
  Heading,
  Text,
  Badge,
  Button,
  Icon,
  Divider,
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
  Spinner,
  toast,
} from '@xenon-kit/web';
import {
  Newspaper,
  DownloadSimple,
  PaperPlaneTilt,
  Sparkle,
  TrendUp,
  CalendarBlank,
  ArrowClockwise,
} from '@phosphor-icons/react';

export function ExecutiveDigest() {
  const [days, setDays] = useState<number>(7);
  const [data, setData] = useState<ExecutiveDigestPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    fetchExecutiveDigest(days)
      .then((payload) => {
        if (active) {
          setData(payload);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          toast.error('Failed to load Executive Digest', {
            description: 'Ensure the backend server is running on port 3001.',
          });
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [days]);

  const handlePeriodChange = (newDays: number) => {
    if (newDays === days) return;
    setLoading(true);
    setDays(newDays);
  };

  const handleRefresh = async () => {
    setLoading(true);
    try {
      const payload = await fetchExecutiveDigest(days);
      setData(payload);
      toast.success('Digest Refreshed', {
        description: `Compiled latest ${days}-day competitive activity.`,
      });
    } catch {
      toast.error('Refresh Failed', {
        description: 'Could not refresh digest from backend.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (!data) return;
    const blob = new Blob([data.markdownReport], { type: 'text/markdown;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const dateStr = new Date().toISOString().split('T')[0];
    link.download = `executive_digest_${data.periodDays}d_${dateStr}.md`;
    link.click();
    URL.revokeObjectURL(link.href);
    toast.success('Digest Downloaded', {
      description: `Saved ${data.periodDays}-day Executive Digest (.md).`,
    });
  };

  const handleSendToWebhooks = async () => {
    setSending(true);
    try {
      const res = await sendExecutiveDigest(days);
      toast.success('Digest Delivered!', {
        description: res.message,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Configure Slack or Discord in Integrations (⌘I) first.';
      toast.error('Webhook Delivery Failed', {
        description: msg,
      });
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <Surface
        variant="default"
        padding={48}
        style={{
          borderRadius: 'var(--x-radius)',
          border: '1px solid var(--x-border)',
          textAlign: 'center',
        }}
      >
        <Group justify="center" gap={12} align="center">
          <Spinner size="md" />
          <Text styleKey="callout" weight={300} style={{ color: 'var(--x-text-muted)' }}>
            Compiling {days}-day Executive Digest & competitive highlights...
          </Text>
        </Group>
      </Surface>
    );
  }

  if (!data) {
    return null;
  }

  return (
    <Stack gap={24}>
      {/* 1. Header & Action Bar */}
      <Surface
        variant="default"
        padding={24}
        style={{
          borderRadius: 'var(--x-radius)',
          border: '1px solid var(--x-border)',
          backgroundColor: 'var(--x-surface-1)',
        }}
      >
        <Group justify="space-between" align="center" wrap="wrap" gap={16}>
          <div>
            <Group gap={8} align="center">
              <Icon size="sm" style={{ color: 'var(--x-accent)' }}>
                <Newspaper weight="thin" />
              </Icon>
              <Heading level={2} styleKey="title3" weight={300}>
                Weekly Executive Digest
              </Heading>
              <Badge variant="subtle" tone="accent" size="sm">
                Auto-Scheduled
              </Badge>
            </Group>
            <Text styleKey="callout" weight={300} style={{ color: 'var(--x-text-muted)', marginTop: '4px' }}>
              Consolidated market summary of all competitor shifts, pricing updates, and AI briefings.
            </Text>
          </div>

          <Group gap={8} align="center" wrap="wrap">
            {/* Period Selector Pills */}
            <Group gap={4} align="center">
              {[7, 14, 30].map((d) => (
                <Button
                  key={d}
                  variant={days === d ? 'accent' : 'ghost'}
                  size="sm"
                  onClick={() => handlePeriodChange(d)}
                >
                  <Icon size="xs">
                    <CalendarBlank weight="thin" />
                  </Icon>
                  <span>{d}d</span>
                </Button>
              ))}
            </Group>

            <Button
              variant="outline"
              size="sm"
              disabled={sending}
              onClick={handleSendToWebhooks}
            >
              {sending ? (
                <Spinner size="xs" />
              ) : (
                <Icon size="sm">
                  <PaperPlaneTilt weight="thin" />
                </Icon>
              )}
              <span>{sending ? 'Sending...' : 'Send to Slack / Discord'}</span>
            </Button>

            <Button variant="accent" size="sm" onClick={handleDownload}>
              <Icon size="sm">
                <DownloadSimple weight="thin" />
              </Icon>
              <span>Download (.md)</span>
            </Button>

            <Button variant="ghost" size="sm" onClick={handleRefresh}>
              <Icon size="sm">
                <ArrowClockwise weight="thin" />
              </Icon>
            </Button>
          </Group>
        </Group>
      </Surface>

      {/* 2. Period Scorecard Ribbon */}
      <Surface
        variant="default"
        padding={0}
        style={{
          borderRadius: 'var(--x-radius)',
          border: '1px solid var(--x-border)',
          overflow: 'hidden',
          backgroundColor: 'var(--x-surface-1)',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            alignItems: 'center',
          }}
        >
          <div style={{ padding: '16px 20px' }}>
            <Text styleKey="caption2" weight={400} style={{ color: 'var(--x-text-muted)', letterSpacing: '0.04em' }}>
              CHANGES ({data.periodDays} DAYS)
            </Text>
            <Group align="center" gap={8} style={{ marginTop: '4px' }}>
              <Text styleKey="title2" weight={400}>
                {data.totalChangesInPeriod}
              </Text>
              <Badge variant="subtle" tone="accent" size="sm">
                Detected
              </Badge>
            </Group>
          </div>

          <Divider orientation="vertical" />

          <div style={{ padding: '16px 20px' }}>
            <Text styleKey="caption2" weight={400} style={{ color: 'var(--x-text-muted)', letterSpacing: '0.04em' }}>
              HIGH-IMPACT SHIFTS
            </Text>
            <Group align="center" gap={8} style={{ marginTop: '4px' }}>
              <Text styleKey="title2" weight={400}>
                {data.highImpactCount}
              </Text>
              <Badge variant="subtle" tone={data.highImpactCount > 0 ? 'danger' : 'neutral'} size="sm">
                Critical
              </Badge>
            </Group>
          </div>

          <Divider orientation="vertical" />

          <div style={{ padding: '16px 20px' }}>
            <Text styleKey="caption2" weight={400} style={{ color: 'var(--x-text-muted)', letterSpacing: '0.04em' }}>
              TOP MOVER
            </Text>
            <Group align="center" gap={8} style={{ marginTop: '4px' }}>
              <Text styleKey="callout" weight={400}>
                {data.topMover}
              </Text>
              {data.totalChangesInPeriod > 0 && (
                <Badge variant="outline" tone="accent" size="sm">
                  <Icon size="xs">
                    <TrendUp weight="thin" />
                  </Icon>
                  <span>Leader</span>
                </Badge>
              )}
            </Group>
          </div>

          <Divider orientation="vertical" />

          <div style={{ padding: '16px 20px' }}>
            <Text styleKey="caption2" weight={400} style={{ color: 'var(--x-text-muted)', letterSpacing: '0.04em' }}>
              PRICING TIERS
            </Text>
            <Group align="center" gap={8} style={{ marginTop: '4px' }}>
              <Text styleKey="title2" weight={400}>
                {data.totalPricingTiers}
              </Text>
              <Badge variant="outline" tone="neutral" size="sm">
                Monitored
              </Badge>
            </Group>
          </div>
        </div>
      </Surface>

      {/* 3. Executive Brief */}
      <Surface
        variant="default"
        padding={20}
        style={{
          borderRadius: 'var(--x-radius)',
          border: '1px solid var(--x-border)',
          backgroundColor: 'var(--x-surface-1)',
        }}
      >
        <Group gap={12} align="flex-start">
          <Icon size="sm" style={{ color: 'var(--x-accent)', marginTop: '2px', flexShrink: 0 }}>
            <Sparkle weight="thin" />
          </Icon>
          <div style={{ flex: 1 }}>
            <Text styleKey="callout" weight={400} style={{ marginBottom: '4px' }}>
              Executive Brief ({data.periodDays}-Day Window)
            </Text>
            <Text styleKey="callout" weight={300} style={{ lineHeight: 1.6 }}>
              {data.executiveBrief}
            </Text>
          </div>
        </Group>
      </Surface>

      {/* 4. Key Highlights */}
      <Surface
        variant="default"
        padding={0}
        style={{
          borderRadius: 'var(--x-radius)',
          border: '1px solid var(--x-border)',
          overflow: 'hidden',
        }}
      >
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--x-border)' }}>
          <Group justify="space-between" align="center">
            <Text styleKey="callout" weight={400}>
              Key Competitive Highlights
            </Text>
            <Badge variant="subtle" tone="accent" size="sm">
              {data.highlights.length} Events
            </Badge>
          </Group>
        </div>

        {data.highlights.length === 0 ? (
          <div style={{ padding: '32px 20px', textAlign: 'center' }}>
            <Text styleKey="callout" weight={300} style={{ color: 'var(--x-text-muted)' }}>
              No website changes detected in the last {data.periodDays} days.
            </Text>
          </div>
        ) : (
          <div>
            {data.highlights.map((item, idx) => (
              <div
                key={item.id}
                style={{
                  padding: '16px 20px',
                  borderBottom: idx < data.highlights.length - 1 ? '1px solid var(--x-border)' : 'none',
                }}
              >
                <Group justify="space-between" align="center" style={{ marginBottom: '6px' }}>
                  <Group gap={8} align="center">
                    <Badge
                      variant="subtle"
                      tone={
                        item.significance === 'HIGH'
                          ? 'danger'
                          : item.significance === 'MEDIUM'
                            ? 'warning'
                            : 'neutral'
                      }
                      size="sm"
                    >
                      {item.significance}
                    </Badge>
                    <Text styleKey="callout" weight={400}>
                      {item.competitorDomain}
                    </Text>
                  </Group>
                  <Text styleKey="caption2" weight={300} style={{ color: 'var(--x-text-muted)' }}>
                    {new Date(item.detectedAt).toLocaleDateString()}
                  </Text>
                </Group>
                <Text styleKey="caption1" weight={300} style={{ color: 'var(--x-text)', lineHeight: 1.5 }}>
                  {item.summary}
                </Text>
              </div>
            ))}
          </div>
        )}
      </Surface>

      {/* 5. Competitor Breakdown Table */}
      <Surface
        variant="default"
        padding={0}
        style={{
          borderRadius: 'var(--x-radius)',
          border: '1px solid var(--x-border)',
          overflow: 'hidden',
        }}
      >
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--x-border)' }}>
          <Text styleKey="callout" weight={400}>
            Competitor Activity Breakdown
          </Text>
        </div>

        <Table variant="default" size="sm">
          <TableHeader>
            <TableRow>
              <TableHead>COMPETITOR</TableHead>
              <TableHead>HEADLINE</TableHead>
              <TableHead style={{ textAlign: 'center' }}>SHIFTS</TableHead>
              <TableHead style={{ textAlign: 'center' }}>HIGH IMPACT</TableHead>
              <TableHead style={{ textAlign: 'right' }}>ENTRY PRICE</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.competitorBreakdown.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <Text styleKey="caption1" weight={400}>
                    {c.domain}
                  </Text>
                </TableCell>
                <TableCell>
                  <Text styleKey="caption2" weight={300} style={{ color: 'var(--x-text-muted)' }}>
                    {c.latestHeadline}
                  </Text>
                </TableCell>
                <TableCell style={{ textAlign: 'center' }}>
                  <Badge variant="subtle" tone="neutral" size="sm">
                    {c.changesCount}
                  </Badge>
                </TableCell>
                <TableCell style={{ textAlign: 'center' }}>
                  <Badge variant="subtle" tone={c.highImpactCount > 0 ? 'danger' : 'neutral'} size="sm">
                    {c.highImpactCount}
                  </Badge>
                </TableCell>
                <TableCell style={{ textAlign: 'right' }}>
                  <Text styleKey="caption1" weight={400}>
                    {c.lowestPrice}
                  </Text>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Surface>
    </Stack>
  );
}
