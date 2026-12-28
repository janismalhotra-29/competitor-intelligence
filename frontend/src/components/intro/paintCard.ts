import type { Card } from './cards';

/** Drawn larger than it is shown, so that it stays sharp when a card is opened */
const SCALE = 1.5;
const [WIDTH, HEIGHT] = [1024, 700];
const PAD = 60;
const FONT = '"Archivo Variable", system-ui, sans-serif';
const INK = '#2c111b';

/** The largest size, up to `most`, at which the text fits on one line. */
function line(g: CanvasRenderingContext2D, text: string, y: number, most: number, weight = 800) {
  let size = most;
  do g.font = `${weight} ${size}px ${FONT}`;
  while (g.measureText(text).width > WIDTH - PAD * 2 && (size -= 4) > 24);
  g.fillText(text, PAD, y);
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    // Needed to draw it in 3D when the backend runs at another address
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/** Draws what is printed on a card: a name and a few huge words, because cards are small and at an angle. Sentences belong in the page itself. */
export async function paintCard(card: Card, color: string): Promise<HTMLCanvasElement> {
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH * SCALE, height: HEIGHT * SCALE });
  const g = canvas.getContext('2d')!;
  const image = card.kind === 'site' ? await loadImage(card.image) : null;
  g.scale(SCALE, SCALE);

  g.fillStyle = card.kind === 'price' ? '#ffffff' : color;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  g.fillStyle = INK;
  line(g, card.row.domain, 104, 64, 700);

  if (card.kind === 'price') {
    line(g, card.price, 460, 330);
    line(g, 'a month', 600, 92, 700);
  } else if (card.kind === 'change') {
    const { short, prices } = card.news;
    line(g, short, prices ? 350 : 440, 190);
    line(g, prices ? `${prices.from} → ${prices.to}` : (card.when ?? ''), 590, prices ? 190 : 92, prices ? 800 : 700);
  } else if (image) {
    const bar = 150;
    const scale = Math.max(WIDTH / image.width, (HEIGHT - bar) / image.height);
    g.drawImage(image, 0, 0, WIDTH / scale, (HEIGHT - bar) / scale, 0, bar, WIDTH, HEIGHT - bar);
  } else line(g, 'Website', 440, 190);
  return canvas;
}
