import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Snapshot } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AiAnalysisService } from '../ai-analysis/ai-analysis.service.js';
import { ScreenshotService } from '../screenshots/screenshot.service.js';
import { WatchWordsService } from '../watch-words/watch-words.service.js';
import { errorMessage } from '../common/errors.js';
import { buildChangeExcerpt, diffPageText } from '../common/text-diff.js';

/** The page text can be very long, and the difference already has the part that matters. */
const toHeader = (snapshot: Snapshot | null) =>
  snapshot && {
    id: snapshot.id,
    capturedAt: snapshot.capturedAt,
    pageTitle: snapshot.pageTitle,
    url: snapshot.url,
    screenshotUrl: snapshot.screenshotUrl,
  };

@Injectable()
export class ChangeDetectionService {
  private readonly logger = new Logger(ChangeDetectionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiAnalysis: AiAnalysisService,
    private readonly screenshotService: ScreenshotService,
    private readonly watchWords: WatchWordsService,
  ) {}

  /**
   * Filters out dynamic content noise (e.g. timestamps, relative time, session tokens)
   * so that minor dynamic updates don't trigger false-positive changes or AI bills.
   */
  normalizeTextForComparison(text: string): string {
    if (!text) return '';
    return (
      text
        // Relative time (e.g. "5 minutes ago", "1 hour ago", "3 days ago")
        .replace(/\b\d+\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)\s+ago\b/gi, '')
        // Clock times (e.g. 10:45:12 AM, 14:30)
        .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM|am|pm)?\b/g, '')
        // ISO and standard date formats (e.g. 2026-10-19, Oct 19, 2026, 19/10/2026)
        .replace(/\b\d{4}-\d{2}-\d{2}\b/g, '')
        .replace(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4}\b/gi, '')
        .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/g, '')
        // Hex session/CSRF tokens (32+ chars)
        .replace(/\b[a-f0-9]{32,64}\b/gi, '')
        // Whitespace collapse
        .replace(/\s+/g, ' ')
        .trim()
    );
  }

  async detectChangesForNewSnapshot(newSnapshotId: string, competitorId: string) {
    this.logger.log(`Detecting changes for snapshot: ${newSnapshotId}`);

    const snapshots = await this.prisma.snapshot.findMany({
      where: { competitorId, status: 'SUCCESS' },
      orderBy: { capturedAt: 'desc' },
      take: 2,
    });

    if (snapshots.length < 2) {
      this.logger.log(`Only 1 snapshot found. Baseline established for competitor ${competitorId}`);
      const existingBaseline = await this.prisma.change.findFirst({
        where: { competitorId, newSnapshotId: snapshots[0].id },
      });
      if (!existingBaseline) {
        await this.prisma.change.create({
          data: {
            competitorId,
            newSnapshotId: snapshots[0].id,
            hasChanges: false,
            diffSummary: 'Initial baseline snapshot established.',
          },
        });
      }
      return;
    }

    const [latestSnapshot, previousSnapshot] = snapshots;

    if (latestSnapshot.id !== newSnapshotId) {
      this.logger.warn(`Snapshot ${newSnapshotId} is not the latest. Skipping detection.`);
      return;
    }

    const oldRawText = previousSnapshot.extractedText || '';
    const newRawText = latestSnapshot.extractedText || '';

    const saveChange = (hasChanges: boolean, diffSummary: string) =>
      this.prisma.change.create({
        data: {
          competitorId,
          oldSnapshotId: previousSnapshot.id,
          newSnapshotId: latestSnapshot.id,
          hasChanges,
          diffSummary,
        },
      });

    if (oldRawText === newRawText) {
      this.logger.log(`No textual changes detected for competitor ${competitorId}`);
      await saveChange(false, 'No changes detected.');
      return;
    }

    // Whitespace is ignored so that a layout or line-break difference is not reported as a change
    const withoutNoise = (text: string) => this.normalizeTextForComparison(text).replace(/\s/g, '');
    if (withoutNoise(oldRawText) === withoutNoise(newRawText)) {
      this.logger.log(`Dynamic content noise filtered out; no substantive change for competitor ${competitorId}`);
      await saveChange(false, 'No meaningful changes detected (dynamic noise filtered).');
      return;
    }

    const differences = diffPageText(oldRawText, newRawText);

    const added = differences.filter((part) => part.added);
    const removed = differences.filter((part) => part.removed);
    const changedChars = [...added, ...removed].reduce((sum, part) => sum + part.value.length, 0);

    const diffSummary = `Detected ${added.length} added block(s) and ${removed.length} removed block(s).`;
    this.logger.log(`Meaningful changes detected: ${diffSummary}`);

    const change = await saveChange(true, diffSummary);

    this.watchWords.alertOnMentions(change, oldRawText, newRawText).catch((err) => {
      this.logger.error('Could not check the watch words', err);
    });

    // Trigger AI Analysis in the background for grounded assessment
    this.aiAnalysis.analyzeChange(change.id, buildChangeExcerpt(differences), changedChars).catch((err) => {
      this.logger.error('Background AI analysis failed', err);
    });

    // Pre-compute visual pixel diff in the background if screenshots are ready
    if (previousSnapshot.id && latestSnapshot.id) {
      this.screenshotService.generateVisualDiff(previousSnapshot.id, latestSnapshot.id).catch((err) => {
        this.logger.warn(`Failed to pre-compute visual diff for change ${change.id}: ${errorMessage(err)}`);
      });
    }
  }

  async getChangesByCompetitorId(competitorId: string) {
    return this.prisma.change.findMany({
      where: { competitorId },
      orderBy: { detectedAt: 'desc' },
      include: { aiSummary: true },
    });
  }

  async getChangeDiff(changeId: string) {
    const change = await this.prisma.change.findUnique({
      where: { id: changeId },
      include: { aiSummary: true },
    });

    if (!change) {
      throw new NotFoundException('Change record not found');
    }

    const newSnapshot = await this.prisma.snapshot.findUnique({
      where: { id: change.newSnapshotId },
    });

    const oldSnapshot = change.oldSnapshotId
      ? await this.prisma.snapshot.findUnique({
          where: { id: change.oldSnapshotId },
        })
      : null;

    const oldText = oldSnapshot?.extractedText || '';
    const newText = newSnapshot?.extractedText || '';

    const diffChunks = diffPageText(oldText, newText);

    let visualDiff = null;
    if (oldSnapshot?.id && newSnapshot?.id) {
      try {
        visualDiff = await this.screenshotService.generateVisualDiff(oldSnapshot.id, newSnapshot.id);
      } catch (err) {
        this.logger.warn(`Could not load visual diff for change ${changeId}: ${errorMessage(err)}`);
      }
    }

    return {
      changeId: change.id,
      competitorId: change.competitorId,
      detectedAt: change.detectedAt,
      diffSummary: change.diffSummary,
      hasChanges: change.hasChanges,
      oldSnapshot: toHeader(oldSnapshot),
      newSnapshot: toHeader(newSnapshot),
      diffChunks,
      aiSummary: change.aiSummary,
      visualDiff,
    };
  }
}
