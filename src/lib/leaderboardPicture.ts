import { monthTitle } from './calendar';
import { background, bar, C, card, COL, fit, GAP, makePicture, PAD, setFont, text, WIDTH, type Ctx } from './picture';
import { CATEGORIES, type Leaderboard, type Place } from './leaderboard';

/**
 * Draws a month's leaderboard as a picture to send to clients. In the chosen
 * colour scheme, always light. Only board names appear, and only the
 * top places: nobody is shown coming last.
 */

const LINE = 46;
/** A place in a category: its line and a bar under it. */
const PLACE = 66;
/** Most names shown per card; ties can make a longer list. */
const MAX_NAMES = 5;

/** "1. Alex S.        12 sessions", with the name cut short if needed. */
function placeLine(ctx: Ctx, p: Place, value: string, x: number, y: number, w: number, color = C.text) {
  const weight = p.place === 1 ? 700 : 400;
  const size = p.place === 1 ? 32 : 28;
  text(ctx, value, x + w, y, size, weight, color, 'right');
  const room = w - ctx.measureText(value).width - 20;
  text(ctx, fit(ctx, `${p.place}. ${p.name}`, room), x, y, size, weight, color);
}

const cardHeight = (places: Place[]) => 120 + Math.min(places.length, MAX_NAMES) * PLACE + (places.length > MAX_NAMES ? LINE : 0);

function layout(board: Leaderboard) {
  const cards = CATEGORIES.map((c) => ({ ...c, places: board.categories[c.id] })).filter((c) => c.places.length > 0);
  const rows = Array.from({ length: Math.ceil(cards.length / 2) }, (_, i) => cards.slice(i * 2, i * 2 + 2));
  const winners = board.overall.filter((p) => p.place === 1);
  const runnersUp = board.overall.filter((p) => p.place > 1 && p.place <= 3);
  return { rows, winners, runnersUp, overallHeight: 160 + runnersUp.length * LINE + (runnersUp.length ? 12 : 0) };
}

export function pictureHeight(board: Leaderboard): number {
  const { rows, overallHeight } = layout(board);
  return PAD + 130 + overallHeight + rows.reduce((h, r) => h + GAP + Math.max(...r.map((c) => cardHeight(c.places))), 0) + 90;
}

export function drawLeaderboard(ctx: Ctx, board: Leaderboard, month: string, finished: boolean) {
  const { rows, winners, runnersUp, overallHeight } = layout(board);
  background(ctx, pictureHeight(board));

  text(ctx, 'Leaderboard', PAD, PAD + 50, 60, 700);
  text(ctx, `${monthTitle(month)}${finished ? '' : ' so far'}`, PAD, PAD + 98, 32, 400, C.muted);

  let y = PAD + 130;
  const inner = WIDTH - PAD * 2 - 64;
  card(ctx, PAD, y, WIDTH - PAD * 2, overallHeight, 'hot');
  const onHot = C['on-hot'];
  text(ctx, finished ? '🏆 Overall winner' : '🏆 Overall leader', PAD + 32, y + 54, 28, 600, onHot);
  const points = `${winners[0].value} points`;
  text(ctx, points, PAD + 32 + inner, y + 118, 52, 700, onHot, 'right');
  const room = inner - ctx.measureText(points).width - 24;
  text(ctx, fit(ctx, winners.map((p) => p.name).join(' & '), room), PAD + 32, y + 118, 52, 700, onHot);
  runnersUp.forEach((p, i) => placeLine(ctx, p, `${p.value} point${p.value === 1 ? '' : 's'}`, PAD + 32, y + 176 + i * LINE, inner, onHot));
  y += overallHeight;

  for (const row of rows) {
    y += GAP;
    const h = Math.max(...row.map((c) => cardHeight(c.places)));
    row.forEach((c, i) => {
      const w = row.length === 1 ? WIDTH - PAD * 2 : COL; // an odd one out fills the row
      const x = PAD + i * (COL + GAP);
      card(ctx, x, y, w, h);
      text(ctx, c.title, x + 28, y + 50, 34, 700);
      setFont(ctx, 23);
      text(ctx, fit(ctx, c.about, w - 56), x + 28, y + 82, 23, 400, C.muted);
      c.places.slice(0, MAX_NAMES).forEach((p, n) => {
        placeLine(ctx, p, c.format(p.value), x + 28, y + 134 + n * PLACE, w - 56);
        bar(ctx, x + 28, y + 148 + n * PLACE, w - 56, p.value / c.places[0].value);
      });
      const more = c.places.length - MAX_NAMES;
      if (more > 0) text(ctx, `and ${more} more`, x + 28, y + 134 + MAX_NAMES * PLACE, 26, 400, C.muted);
    });
    y += h;
  }
  text(ctx, '1st, 2nd and 3rd in each category earn 3, 2 and 1 points', WIDTH / 2, y + 52, 24, 400, C.muted, 'center');
}

export const makeLeaderboardPicture = (board: Leaderboard, month: string, finished: boolean) =>
  makePicture(
    () => pictureHeight(board),
    (ctx) => drawLeaderboard(ctx, board, month, finished),
  );
