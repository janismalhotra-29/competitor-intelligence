import { PNG } from 'pngjs';
import { compareImages } from './image-diff.js';

/** One color, with a black square in the top left corner */
function picture(width: number, height: number, square = 0): Buffer {
  const png = new PNG({ width, height });
  png.data.fill(200);
  for (let i = 3; i < png.data.length; i += 4) png.data[i] = 255;
  for (let y = 0; y < square; y++)
    for (let x = 0; x < square; x++) png.data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
  return PNG.sync.write(png);
}

const pixel = (image: Buffer, x: number, y: number) => {
  const png = PNG.sync.read(image);
  return [...png.data.subarray((y * png.width + x) * 4, (y * png.width + x) * 4 + 4)];
};

describe('compareImages', () => {
  it('marks what is new and dims the rest', () => {
    const { image, meta } = compareImages(picture(20, 20), picture(20, 20, 10));
    expect(meta).toEqual({ diffPercentage: 25, diffPixels: 100, totalPixels: 400, width: 20, height: 20 });
    expect(pixel(image, 2, 2)).toEqual([255, 0, 80, 255]);
    expect(pixel(image, 15, 15)).toEqual([150, 150, 150, 255]);
  });

  it('finds nothing in two equal pictures', () => {
    expect(compareImages(picture(8, 8, 3), picture(8, 8, 3)).meta.diffPixels).toBe(0);
  });

  it('compares a page that became longer', () => {
    const { meta } = compareImages(picture(20, 10), picture(20, 20, 20));
    expect(meta).toMatchObject({ width: 20, height: 20, diffPixels: 400 });
  });
});
