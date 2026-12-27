import { Injectable, Logger } from '@nestjs/common';
import * as path from 'path';
import * as fs from 'fs';
import { compareImages } from './image-diff.js';
import { errorMessage } from '../common/errors.js';
import { BrowserService } from '../browser/browser.service.js';

export interface VisualDiffResult {
  diffImageUrl: string;
  diffPercentage: number;
  diffPixels: number;
  totalPixels: number;
  width: number;
  height: number;
}

/** Ids become part of a file name, so they must not be able to point to another folder. */
const isSafeId = (id: string) => /^[\w-]+$/.test(id);

@Injectable()
export class ScreenshotService {
  private readonly logger = new Logger(ScreenshotService.name);
  private readonly storageDir = path.resolve(process.cwd(), 'uploads', 'screenshots');

  constructor(private readonly browser: BrowserService) {
    if (!fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true });
    }
  }

  /**
   * Captures a desktop viewport screenshot for a validated public URL.
   * Returns the relative endpoint path (e.g., /snapshots/:id/screenshot) or null on failure.
   */
  async captureScreenshot(url: string, snapshotId: string): Promise<string | null> {
    const filename = `screenshot-${snapshotId}.png`;
    const filePath = path.join(this.storageDir, filename);

    try {
      this.logger.log(`Capturing visual screenshot for snapshot ${snapshotId}: ${url}`);
      await this.browser.withPage(url, (page) => page.screenshot({ path: filePath, type: 'png' }));
      this.logger.log(`Screenshot saved successfully: ${filename}`);

      return `/snapshots/${snapshotId}/screenshot`;
    } catch (error) {
      this.logger.warn(`Screenshot capture failed gracefully for ${url}: ${errorMessage(error)}`);
      return null;
    }
  }

  /**
   * Securely resolves a screenshot file path by snapshotId, preventing directory traversal.
   */
  getScreenshotPathBySnapshotId(snapshotId: string): string | null {
    if (!isSafeId(snapshotId)) {
      return null;
    }

    const filename = `screenshot-${snapshotId}.png`;
    const resolvedPath = path.join(this.storageDir, filename);

    if (!resolvedPath.startsWith(this.storageDir)) {
      return null;
    }

    if (!fs.existsSync(resolvedPath)) {
      return null;
    }

    return resolvedPath;
  }

  /** Marks on the new screenshot what is different from the old one. The result is kept, as it never changes. */
  async generateVisualDiff(oldSnapshotId: string, newSnapshotId: string): Promise<VisualDiffResult | null> {
    if (!isSafeId(oldSnapshotId) || !isSafeId(newSnapshotId)) {
      return null;
    }

    const diffFilename = `diff-${oldSnapshotId}-${newSnapshotId}.png`;
    const metaFilename = `diff-${oldSnapshotId}-${newSnapshotId}.json`;
    const diffPath = path.join(this.storageDir, diffFilename);
    const metaPath = path.join(this.storageDir, metaFilename);

    // Return cached diff if both image and metadata exist
    if (fs.existsSync(diffPath) && fs.existsSync(metaPath)) {
      try {
        const cachedMeta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        return {
          diffImageUrl: `/snapshots/visual-diff?oldSnapshotId=${oldSnapshotId}&newSnapshotId=${newSnapshotId}`,
          ...cachedMeta,
        };
      } catch {
        this.logger.warn(`Failed to parse cached visual diff meta: ${metaPath}`);
      }
    }

    const oldPath = this.getScreenshotPathBySnapshotId(oldSnapshotId);
    const newPath = this.getScreenshotPathBySnapshotId(newSnapshotId);

    if (!oldPath || !newPath) {
      return null;
    }

    try {
      this.logger.log(`Generating visual pixel diff between ${oldSnapshotId} and ${newSnapshotId}`);

      const { image, meta } = compareImages(fs.readFileSync(oldPath), fs.readFileSync(newPath));
      fs.writeFileSync(diffPath, image);
      fs.writeFileSync(metaPath, JSON.stringify(meta), 'utf8');
      this.logger.log(`Visual diff completed: ${meta.diffPercentage}% of the pixels changed`);

      return {
        diffImageUrl: `/snapshots/visual-diff?oldSnapshotId=${oldSnapshotId}&newSnapshotId=${newSnapshotId}`,
        ...meta,
      };
    } catch (error) {
      this.logger.error(
        `Error generating visual diff between ${oldSnapshotId} and ${newSnapshotId}: ${errorMessage(error)}`,
      );
      return null;
    }
  }

  /**
   * Securely resolves a visual diff screenshot file path, preventing directory traversal.
   */
  getVisualDiffPath(oldSnapshotId: string, newSnapshotId: string): string | null {
    if (!isSafeId(oldSnapshotId) || !isSafeId(newSnapshotId)) {
      return null;
    }

    const diffFilename = `diff-${oldSnapshotId}-${newSnapshotId}.png`;
    const resolvedPath = path.join(this.storageDir, diffFilename);

    if (!resolvedPath.startsWith(this.storageDir) || !fs.existsSync(resolvedPath)) {
      return null;
    }

    return resolvedPath;
  }
}
