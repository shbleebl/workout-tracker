/** Shared pieces for drawing pictures to send to clients: always light colours, one phone wide. */

export const WIDTH = 1080; // a phone's width at full sharpness
export const PAD = 48;
export const GAP = 24;
export const COL = (WIDTH - PAD * 2 - GAP) / 2;
const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
export const C = {
  bg: '#f4f5f7',
  card: '#ffffff',
  border: '#d8dde3',
  text: '#1c2128',
  muted: '#5b6573',
  gold: '#fff8e1',
  goldBorder: '#f0d58a',
  green: '#e8f5e9',
  greenBorder: '#a5d6a7',
  greenText: '#2e7d32',
  blue: '#1f6feb',
};

export type Ctx = Pick<CanvasRenderingContext2D, 'fillText' | 'measureText' | 'fillRect' | 'beginPath' | 'roundRect' | 'fill' | 'stroke'> & {
  font: string;
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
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

export function box(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, border: string, radius = 24) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function text(ctx: Ctx, value: string, x: number, y: number, size: number, weight = 400, color = C.text, align: CanvasTextAlign = 'left') {
  setFont(ctx, size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
}

export function background(ctx: Ctx, height: number) {
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, WIDTH, height);
}

/** Draws on a canvas and returns the PNG. `height` may measure text, so it gets the drawing context too. */
export async function makePicture(height: (ctx: Ctx) => number, draw: (ctx: Ctx) => void): Promise<Blob> {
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
