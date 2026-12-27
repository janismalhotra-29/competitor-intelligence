import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

export interface ImageDiff {
  image: Buffer;
  meta: { diffPercentage: number; diffPixels: number; totalPixels: number; width: number; height: number };
}

const HIGHLIGHT = [255, 0, 80, 255];
/** The page itself is a little darker, so that the marked parts stand out */
const DIMMED = 0.75;
/** Ignores the tiny differences that font smoothing makes */
const THRESHOLD = 0.2;

/** Adds white at the right and the bottom, as pages can grow or shrink between two pictures. */
function padTo(source: PNG, width: number, height: number): PNG {
  if (source.width === width && source.height === height) return source;
  const padded = new PNG({ width, height });
  padded.data.fill(255);
  PNG.bitblt(source, padded, 0, 0, source.width, source.height, 0, 0);
  return padded;
}

/** The new picture, with every pixel marked that is different from the old one. */
export function compareImages(before: Buffer, after: Buffer): ImageDiff {
  const [oldImage, newImage] = [PNG.sync.read(before), PNG.sync.read(after)];
  const width = Math.max(oldImage.width, newImage.width);
  const height = Math.max(oldImage.height, newImage.height);
  const newPage = padTo(newImage, width, height);

  const mask = new PNG({ width, height });
  const diffPixels = pixelmatch(padTo(oldImage, width, height).data, newPage.data, mask.data, width, height, {
    threshold: THRESHOLD,
    includeAA: false,
    diffMask: true,
  });

  const marked = new PNG({ width, height });
  for (let i = 0; i < marked.data.length; i += 4) {
    const isDifferent = mask.data[i + 3] > 0 && (mask.data[i] > 0 || mask.data[i + 1] > 0 || mask.data[i + 2] > 0);
    if (isDifferent) {
      marked.data.set(HIGHLIGHT, i);
    } else {
      for (let c = 0; c < 3; c++) marked.data[i + c] = Math.round(newPage.data[i + c] * DIMMED);
      marked.data[i + 3] = newPage.data[i + 3];
    }
  }

  const totalPixels = width * height;
  const diffPercentage = Number(((diffPixels / totalPixels) * 100).toFixed(2));
  return { image: PNG.sync.write(marked), meta: { diffPercentage, diffPixels, totalPixels, width, height } };
}
