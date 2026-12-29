import { schemeColours } from './schemeColours';
import { getScheme } from './theme';

/** Shared pieces for drawing pictures to send to clients: the chosen colour scheme, always in light, one phone wide. */

export const WIDTH = 1080; // a phone's width at full sharpness
export const PAD = 48;
export const GAP = 24;
export const COL = (WIDTH - PAD * 2 - GAP) / 2;
const FONT = '"Sora Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
/** The colours being drawn with. makePicture sets them to the scheme chosen in Settings. */
export let C = schemeColours('voltage', 'light');

export type Ctx = Pick<CanvasRenderingContext2D, 'fillText' | 'measureText' | 'fillRect' | 'beginPath' | 'roundRect' | 'fill' | 'stroke' | 'createLinearGradient'> & {
  font: string;
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetY: number;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
};

export const setFont = (ctx: Ctx, size: number, weight = 400) => {
  ctx.font = `${weight} ${size}px ${FONT}`;
};

/** Shortens text with "…" until it fits. */
export function fit(ctx: Ctx, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  const chars = [...text]; // whole characters, so an emoji is never cut in half
  while (chars.length > 1 && ctx.measureText(`${chars.join('').trimEnd()}…`).width > width) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** Breaks text into lines that fit, keeping the line breaks that were typed. */
export function wrap(ctx: Ctx, value: string, width: number): string[] {
  return value
    .trim()
    .split('\n')
    .flatMap((paragraph) => {
      const lines: string[] = [];
      let line = '';
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const longer = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(longer).width > width) {
          lines.push(line);
          line = word;
        } else line = longer;
      }
      return [...lines, line].map((l) => fit(ctx, l, width));
    });
}

/** A fade from the top left to the bottom right, like the cards in the app. */
function fade(ctx: Ctx, x: number, y: number, w: number, h: number, colours: string[]) {
  const g = ctx.createLinearGradient(x + w * 0.2, y, x + w * 0.8, y + h);
  colours.forEach((c, i) => g.addColorStop(i / (colours.length - 1), c));
  return g;
}

function shape(ctx: Ctx, x: number, y: number, w: number, h: number, radius: number, fill: unknown) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function box(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, border: string, radius = 24) {
  shape(ctx, x, y, w, h, radius, fill);
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** An ombre card with a shadow: plain, or "hot" for the part that matters most (use C['on-hot'] for its words). */
export function card(ctx: Ctx, x: number, y: number, w: number, h: number, kind: 'plain' | 'hot' = 'plain') {
  ctx.shadowColor = kind === 'hot' ? C.glow : C.shade;
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 12;
  shape(ctx, x, y, w, h, 32, fade(ctx, x, y, w, h, kind === 'hot' ? [C['hot-1'], C['hot-2']] : [C['card-1'], C['card-2'], C['card-3']]));
  ctx.shadowColor = 'transparent';
}

/** How a result compares with first place. */
export function bar(ctx: Ctx, x: number, y: number, w: number, fraction: number) {
  shape(ctx, x, y, w, 10, 5, C.well);
  const filled = Math.max(10, w * Math.min(1, fraction));
  shape(ctx, x, y, filled, 10, 5, fade(ctx, x, y, filled, 10, [C['hot-1'], C['hot-2']]));
}

export function text(ctx: Ctx, value: string, x: number, y: number, size: number, weight = 400, color = C.text, align: CanvasTextAlign = 'left') {
  setFont(ctx, size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
}

export function background(ctx: Ctx, height: number) {
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = fade(ctx, 0, 0, WIDTH, height, [C['bg-1'], C['bg-2'], C['bg-3']]);
  ctx.fillRect(0, 0, WIDTH, height);
}

/** Draws on a canvas and returns the PNG. `height` may measure text, so it gets the drawing context too. */
export async function makePicture(height: (ctx: Ctx) => number, draw: (ctx: Ctx) => void): Promise<Blob> {
  // Drawing doesn't wait for lettering, so load it first (the second letter is in the file for accents).
  await document.fonts?.load(`700 60px ${FONT}`, 'aő').catch(() => {});
  C = schemeColours(getScheme(), 'light');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The picture couldn’t be made on this device.');
  const h = height(ctx);
  canvas.width = WIDTH;
  canvas.height = h; // resizing clears the canvas, so this comes before drawing
  draw(ctx);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) throw new Error('The picture couldn’t be made on this device.');
  return blob;
}
