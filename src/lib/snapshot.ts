import type { Client, Homework, Session } from '../db/db';
import { dateKey } from '../db/today';
import { addMonths, monthCells, monthOf, monthTitle, sessionsByDay } from './calendar';
import { formatDuration, formatNumber } from './format';
import { dayMark } from './homeworkDays';
import { CATEGORIES, consistency, homeworkTally, listPersonalBests, streakWeeks, type BestSet, type Leaderboard } from './leaderboard';
import { background, box, C, card, COL, fit, GAP, makePicture, PAD, setFont, text, WIDTH, wrap, type Ctx } from './picture';

/**
 * One client's own month as a picture to send them. It leaves out anything
 * private (notes, photos) and anything discouraging: empty sections are
 * skipped, and last month is only mentioned when a number went up.
 */

export interface SnapshotNumber {
  label: string;
  value: string;
  detail: string;
}
export interface Snapshot {
  name: string;
  month: string;
  finished: boolean;
  days: (null | { day: string; trained: boolean; homework: 'all' | 'some' | null })[];
  numbers: SnapshotNumber[];
  bests: { name: string; before: string; after: string }[];
  /** Their top-three places, for the optional leaderboard section. */
  places: string[];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const up = (now: number, before: number) => (before > 0 && now > before ? `up ${now - before} on last month` : '');
const ordinal = (n: number) => ['1st', '2nd', '3rd'][n - 1];

/** "135 lb × 8", "Red band × 12", "10 reps", "0:45", "1.5 mi" */
export function formatBest({ entry, set }: BestSet): string {
  switch (entry.type) {
    case 'weight':
      return `${entry.weightMode === 'label' ? set.weightLabel.trim() || '?' : `${formatNumber(set.weightLb)} lb`} × ${set.reps}`;
    case 'bodyweight':
      return plural(set.reps, 'rep');
    case 'time':
      return formatDuration(set.seconds);
    case 'distance':
      return `${formatNumber(set.distance)} ${entry.distanceUnit}`;
  }
}

export function buildSnapshot(client: Client, sessions: Session[], homework: Homework[], month: string, board: Leaderboard | null, today = dateKey()): Snapshot {
  const mySessions = sessions.filter((s) => s.clientId === client.id);
  const mine = homework.filter((h) => h.clientId === client.id);
  const last = addMonths(month, -1);
  const byDay = sessionsByDay(mySessions);
  const countSessions = (m: string) => [...byDay].reduce((n, [day, list]) => n + (monthOf(day) === m ? list.length : 0), 0);
  const foodDays = (m: string) => new Set(mine.filter((h) => h.kind === 'food').flatMap((h) => h.doneDates.filter((d) => monthOf(d) === m))).size;

  const numbers: SnapshotNumber[] = [];
  const trained = countSessions(month);
  if (trained) numbers.push({ label: 'Sessions', value: String(trained), detail: up(trained, countSessions(last)) });

  const { due, done } = homeworkTally(mine, month, today);
  const extras = mine.filter((h) => h.extra).flatMap((h) => h.doneDates.filter((d) => monthOf(d) === month)).length;
  const percent = consistency(mine, month, today);
  if (done && percent !== null) {
    const before = consistency(mine, last, today) ?? 0;
    const better = before > 0 && percent > before ? `up from ${before}% last month` : '';
    numbers.push({ label: 'Homework done', value: `${percent}%`, detail: better || `${done} of ${due}` });
  } else if (done) numbers.push({ label: 'Homework done', value: String(done), detail: '' });
  if (extras) numbers.push({ label: 'Extra work', value: String(extras), detail: 'On top of the plan' });

  const food = foodDays(month);
  if (food) numbers.push({ label: 'Food tracked', value: plural(food, 'day'), detail: up(food, foodDays(last)) });
  const streak = streakWeeks(mine, month, today);
  if (streak) numbers.push({ label: 'Homework streak', value: plural(streak, 'week'), detail: 'Everything done' });

  // One line per exercise: where the month started, and the best it reached.
  const bests = new Map<string, Snapshot['bests'][number]>();
  for (const b of listPersonalBests(mySessions, month)) {
    const line = bests.get(b.key) ?? { name: b.after.entry.name.trim(), before: formatBest(b.before), after: '' };
    bests.set(b.key, { ...line, after: formatBest(b.after) });
  }

  const places: string[] = [];
  const overall = board?.overall.find((p) => p.clientId === client.id);
  if (overall && overall.place <= 3) places.push(`${ordinal(overall.place)} overall`);
  for (const c of CATEGORIES) {
    const p = board?.categories[c.id].find((x) => x.clientId === client.id);
    if (p) places.push(`${ordinal(p.place)} · ${c.title}`);
  }

  return {
    name: client.name,
    month,
    finished: month < monthOf(today),
    days: monthCells(month).map((day) => {
      if (!day) return null;
      const mark = dayMark(mine, day);
      return { day, trained: byDay.has(day), homework: mark === 'none' ? null : mark };
    }),
    numbers,
    bests: [...bests.values()],
    places,
  };
}

export interface SnapshotOptions {
  message: string;
  showPlaces: boolean;
}

const CELL = 74;
const NUMBER_H = 156;
const LINE = 46;
const MAX_BESTS = 8;
const INNER = WIDTH - PAD * 2;

function layout(ctx: Ctx, s: Snapshot, o: SnapshotOptions) {
  setFont(ctx, 32, 600);
  const message = o.message.trim() ? wrap(ctx, o.message, INNER - 64) : [];
  const places = o.showPlaces ? s.places : [];
  const numberRows = Math.ceil(s.numbers.length / 2);
  const calendar = 60 + Math.ceil(s.days.length / 7) * CELL + 64;
  const bestLines = Math.min(s.bests.length, MAX_BESTS) + (s.bests.length > MAX_BESTS ? 1 : 0);
  const heights = {
    message: message.length ? 56 + message.length * 44 : 0,
    numbers: numberRows ? numberRows * NUMBER_H + (numberRows - 1) * GAP : 0,
    calendar,
    bests: bestLines ? 92 + bestLines * LINE : 0,
    places: places.length ? 92 + Math.ceil(places.length / 2) * LINE : 0,
  };
  return { message, places, heights };
}

export function snapshotHeight(ctx: Ctx, s: Snapshot, o: SnapshotOptions): number {
  const { heights } = layout(ctx, s, o);
  return PAD + 130 + Object.values(heights).reduce((sum, h) => sum + (h ? h + GAP : 0), 0) - GAP + PAD;
}

export function drawSnapshot(ctx: Ctx, s: Snapshot, o: SnapshotOptions) {
  const { message, places, heights } = layout(ctx, s, o);
  background(ctx, snapshotHeight(ctx, s, o));
  setFont(ctx, 60, 700);
  text(ctx, fit(ctx, s.name, INNER), PAD, PAD + 50, 60, 700);
  text(ctx, `${monthTitle(s.month)}${s.finished ? '' : ' so far'}`, PAD, PAD + 98, 32, 400, C.muted);
  let y = PAD + 130;

  if (heights.message) {
    card(ctx, PAD, y, INNER, heights.message, 'hot');
    message.forEach((line, i) => text(ctx, line, PAD + 32, y + 60 + i * 44, 32, 600, C['on-hot']));
    y += heights.message + GAP;
  }

  s.numbers.forEach((n, i) => {
    const alone = i === s.numbers.length - 1 && i % 2 === 0; // an odd one out fills the row
    const x = PAD + (i % 2) * (COL + GAP);
    const top = y + Math.floor(i / 2) * (NUMBER_H + GAP);
    card(ctx, x, top, alone ? INNER : COL, NUMBER_H);
    text(ctx, n.label, x + 28, top + 44, 26, 400, C.muted);
    text(ctx, n.value, x + 28, top + 100, 54, 700);
    if (n.detail) text(ctx, n.detail, x + 28, top + 136, 25, n.detail.startsWith('up ') ? 600 : 400, n.detail.startsWith('up ') ? C['cool-text'] : C.muted);
  });
  if (heights.numbers) y += heights.numbers + GAP;

  card(ctx, PAD, y, INNER, heights.calendar);
  const cellW = (INNER - 48) / 7;
  ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((d, i) => text(ctx, d, PAD + 24 + cellW * (i + 0.5), y + 42, 24, 600, C.muted, 'center'));
  s.days.forEach((d, i) => {
    if (!d) return;
    const x = PAD + 24 + (i % 7) * cellW;
    const top = y + 60 + Math.floor(i / 7) * CELL;
    if (d.trained) box(ctx, x + 4, top + 4, cellW - 8, CELL - 8, C['cool-soft'], C['cool-2'], 14);
    text(ctx, String(Number(d.day.slice(8))), x + cellW / 2, top + 38, 28, d.trained ? 700 : 400, d.trained ? C['cool-text'] : C.text, 'center');
    if (d.homework) dot(ctx, x + cellW / 2, top + 54, d.homework);
  });
  const legend = y + heights.calendar - 26;
  let lx = PAD + 32;
  const label = (value: string) => {
    text(ctx, value, lx, legend, 24, 400, C.muted);
    lx += ctx.measureText(value).width + 36;
  };
  if (s.days.some((d) => d?.trained)) {
    box(ctx, lx, legend - 20, 24, 24, C['cool-soft'], C['cool-2'], 6);
    lx += 34;
    label('Session');
  }
  for (const [mark, words] of [['all', 'Homework done'], ['some', 'Some done']] as const) {
    if (!s.days.some((d) => d?.homework === mark)) continue;
    dot(ctx, lx + 8, legend - 8, mark);
    lx += 26;
    label(words);
  }
  y += heights.calendar + GAP;

  if (heights.bests) {
    card(ctx, PAD, y, INNER, heights.bests);
    text(ctx, 'Personal bests', PAD + 28, y + 52, 34, 700);
    s.bests.slice(0, MAX_BESTS).forEach((b, i) => {
      const line = y + 104 + i * LINE;
      const change = `${b.before} → ${b.after}`;
      text(ctx, change, PAD + INNER - 28, line, 28, 600, C.text, 'right');
      const room = INNER - 56 - ctx.measureText(change).width - 24;
      setFont(ctx, 28);
      text(ctx, fit(ctx, b.name, room), PAD + 28, line, 28);
    });
    if (s.bests.length > MAX_BESTS) text(ctx, `and ${s.bests.length - MAX_BESTS} more`, PAD + 28, y + 104 + MAX_BESTS * LINE, 26, 400, C.muted);
    y += heights.bests + GAP;
  }

  if (heights.places) {
    card(ctx, PAD, y, INNER, heights.places, 'hot');
    text(ctx, '🏆 Leaderboard', PAD + 28, y + 52, 34, 700, C['on-hot']);
    places.forEach((p, i) => text(ctx, p, PAD + 28 + (i % 2) * (COL + GAP), y + 104 + Math.floor(i / 2) * LINE, 28, 600, C['on-hot']));
  }
}

/** Filled = all of the day's homework, half filled = some. Matches the calendar in the app. */
function dot(ctx: Ctx, cx: number, cy: number, mark: 'all' | 'some') {
  box(ctx, cx - 7, cy - 7, 14, 14, mark === 'all' ? C.line : '#ffffff', C.line, 7);
  if (mark === 'all') return;
  ctx.beginPath();
  ctx.roundRect(cx - 7, cy - 7, 7, 14, [7, 0, 0, 7]);
  ctx.fillStyle = C.line;
  ctx.fill();
}

export const makeSnapshotPicture = (s: Snapshot, o: SnapshotOptions) =>
  makePicture(
    (ctx) => snapshotHeight(ctx, s, o),
    (ctx) => drawSnapshot(ctx, s, o),
  );
