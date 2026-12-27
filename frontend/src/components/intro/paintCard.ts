import type { Card } from './cards';

export const CARD_PIXELS = { width: 1024, height: 700 };
const DISPLAY = '"Archivo Variable", "Arial Narrow", sans-serif';
const TEXT = '"Archivo Variable", system-ui, sans-serif';
const INK = '#17121a';
const PAPER = '#f7f4f5';

const mix = (color: string, share: number, other: string) => `color-mix(in oklab, ${color} ${share}%, ${other})`;

function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (line && g.measureText(longer).width > width) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  return line ? [...lines, line] : lines;
}

/** The biggest size at which the text fits. Text that is still too long ends in "…". */
function headline(g: CanvasRenderingContext2D, text: string, x: number, bottom: number, width: number, height: number) {
  for (let size = 116; ; size -= 6) {
    g.font = `800 condensed ${size}px ${DISPLAY}`;
    const lines = wrap(g, text, width);
    const step = size * 1.04;
    if (lines.length * step > height && size > 44) continue;
    const shown = lines.slice(0, Math.floor(height / step));
    if (shown.length < lines.length) shown[shown.length - 1] = shown[shown.length - 1].replace(/[\s,.]*$/, '…');
    shown.forEach((line, i) => g.fillText(line, x, bottom - (shown.length - 1 - i) * step));
    return;
  }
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

/** Draws what is printed on a card. `color` is a plain color, not a variable. */
export async function paintCard(card: Card, color: string): Promise<HTMLCanvasElement> {
  const { width: w, height: h } = CARD_PIXELS;
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = canvas.getContext('2d')!;
  const image = card.kind === 'site' ? await loadImage(card.image) : null;
  const pad = 58;

  const label = (text: string, x: number, y: number, style: string, align: CanvasTextAlign = 'left') => {
    g.font = `600 34px ${TEXT}`;
    g.textAlign = align;
    g.fillStyle = style;
    g.fillText(text, x, y);
    g.textAlign = 'left';
  };

  if (card.kind === 'price') {
    g.fillStyle = PAPER;
    g.fillRect(0, 0, w, h);
    // Ruled like a price list
    g.fillStyle = mix(color, 22, PAPER);
    for (let y = 152; y < h; y += 78) g.fillRect(0, y, w, 2);
    g.fillStyle = color;
    g.fillRect(0, 0, w, 20);
    label(card.row.domain, pad, 104, INK);
    g.fillStyle = mix(color, 72, INK);
    g.font = `850 condensed ${card.price.length > 5 ? 300 : 430}px ${DISPLAY}`;
    g.fillText(card.price, pad - 8, 486);
    label('a month', pad, 546, INK);
    label(card.plans.length > 44 ? `${card.plans.slice(0, 43)}…` : card.plans, pad, 640, mix(color, 60, INK));
  } else if (card.kind === 'site') {
    g.fillStyle = mix(color, 40, INK);
    g.fillRect(0, 0, w, h);
    const bar = 118;
    if (image) {
      const scale = Math.max(w / image.width, (h - bar) / image.height);
      g.drawImage(image, 0, 0, w / scale, (h - bar) / scale, 0, bar, w, h - bar);
    } else {
      g.fillStyle = '#ffffff';
      headline(g, card.row.domain, pad, h - pad, w - pad * 2, 300);
    }
    g.fillStyle = color;
    g.fillRect(0, 0, w, bar);
    label(card.row.domain, pad, 72, '#ffffff');
    label('Website', w - pad, 72, '#ffffffcc', 'right');
  } else {
    const back = g.createLinearGradient(0, 0, w, h);
    back.addColorStop(0, mix(color, 74, 'black'));
    back.addColorStop(1, mix(color, 26, 'black'));
    g.fillStyle = back;
    g.fillRect(0, 0, w, h);
    // One large ring, cut off by the edge, in the color of the competitor
    g.strokeStyle = mix(color, 88, 'white');
    g.globalAlpha = 0.35;
    g.lineWidth = 46;
    g.beginPath();
    g.arc(w - 90, 60, 250, 0, Math.PI * 2);
    g.stroke();
    g.globalAlpha = 1;
    label(card.row.domain, pad, 96, '#ffffff');
    if (card.impact === 'HIGH' || card.impact === 'MEDIUM') {
      const text = card.impact === 'HIGH' ? 'High impact' : 'Medium impact';
      g.font = `600 30px ${TEXT}`;
      const pill = g.measureText(text).width + 44;
      g.fillStyle = card.impact === 'HIGH' ? '#dc2039' : '#ffffff33';
      g.beginPath();
      g.roundRect(w - pad - pill, 54, pill, 60, 6);
      g.fill();
      g.fillStyle = '#ffffff';
      g.fillText(text, w - pad - pill + 22, 95);
    }
    g.fillStyle = '#ffffff';
    headline(g, card.text, pad, h - 132, w - pad * 2, 380);
    label(card.when, pad, h - 52, '#ffffffcc');
  }
  return canvas;
}
