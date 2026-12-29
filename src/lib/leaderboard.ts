import type { Client, Homework, Session, SessionEntry, SetLog } from '../db/db';
import { addDays, dateKey } from '../db/today';
import { addMonths, monthCells, monthOf } from './calendar';
import { dueOn } from './homeworkDays';

/**
 * The monthly leaderboard. Nothing is stored: every number is worked out from
 * sessions and homework, so ticking late homework updates past months too.
 */

export type CategoryId = 'consistent' | 'sessions' | 'homework' | 'food' | 'bests' | 'streak' | 'improved';

const count = (one: string, many = `${one}s`) => (n: number) => `${n} ${n === 1 ? one : many}`;

export const CATEGORIES: { id: CategoryId; title: string; about: string; format: (n: number) => string }[] = [
  { id: 'consistent', title: 'Most consistent', about: 'Homework done, out of what was due', format: (n) => `${n}%` },
  { id: 'sessions', title: 'Most sessions', about: 'Sessions finished', format: count('session') },
  { id: 'homework', title: 'Homework hero', about: 'Exercise and cardio done on their own', format: (n) => `${n} done` },
  { id: 'food', title: 'Food tracker', about: 'Days food was tracked', format: count('day') },
  { id: 'bests', title: 'Personal bests', about: 'Times they beat their own best', format: count('best') },
  { id: 'streak', title: 'Longest streak', about: 'Weeks in a row with all homework done', format: count('week') },
  { id: 'improved', title: 'Most improved', about: 'Homework done, up from last month', format: (n) => `+${n}%` },
];

/** Below this many due in a month, a percentage says too little to compete on. */
export const MIN_DUE = 4;
const POINTS = [3, 2, 1];

/** The name on the board: their nickname, or "Alex S." */
export function boardName(c: Pick<Client, 'name' | 'nickname'>): string {
  if (c.nickname?.trim()) return c.nickname.trim();
  const words = c.name.trim().split(/\s+/);
  return words.length > 1 ? `${words[0]} ${words[words.length - 1][0].toUpperCase()}.` : words[0];
}

const daysOf = (month: string) => monthCells(month).filter((d): d is string => d !== null);

/** Assigned homework due in the month so far, and how much was done. Today only counts once it's ticked. */
export function homeworkTally(homework: Homework[], month: string, today: string): { due: number; done: number } {
  let due = 0;
  let done = 0;
  for (const h of homework) {
    if (h.extra) continue;
    for (const day of daysOf(month)) {
      if (day > today || !dueOn(h, day)) continue;
      const ticked = h.doneDates.includes(day);
      if (day === today && !ticked) continue;
      due++;
      if (ticked) done++;
    }
  }
  return { due, done };
}

/** % of the month's assigned homework done, or null with too little due. */
export function consistency(homework: Homework[], month: string, today: string): number | null {
  const { due, done } = homeworkTally(homework, month, today);
  return due >= MIN_DUE ? Math.round((done / due) * 100) : null;
}

/**
 * Weeks in a row (Sunday to Saturday) with all homework done, up to the last
 * full week that ends in the month. Weeks with none due are skipped, but the
 * month itself needs at least one with some, so an old streak can't keep winning.
 */
export function streakWeeks(homework: Homework[], month: string, today: string): number {
  const plan = homework.filter((h) => !h.extra);
  if (plan.length === 0) return 0;
  const first = plan.reduce((min, h) => (h.startDate < min ? h.startDate : min), plan[0].startDate);
  let saturday = [...daysOf(month)].reverse().find((d) => d < today && isSaturday(d));
  let streak = 0;
  let dueThisMonth = false;
  while (saturday && saturday >= first) {
    let due = 0;
    let missed = false;
    for (let i = 0; i < 7; i++) {
      const day = addDays(saturday, -i);
      for (const h of plan) {
        if (!dueOn(h, day)) continue;
        due++;
        if (!h.doneDates.includes(day)) missed = true;
      }
    }
    if (missed) break;
    if (due) {
      streak++;
      if (monthOf(saturday) === month) dueThisMonth = true;
    }
    saturday = addDays(saturday, -7);
  }
  return dueThisMonth ? streak : 0;
}

function isSaturday(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).getDay() === 6;
}

/** What "better" means for a set: [first compare, then compare]. E.g. heavier, then more reps at that weight. */
function score(e: SessionEntry, s: SetLog): [number, number] {
  switch (e.type) {
    case 'weight':
      return e.weightMode === 'label' ? [s.reps, 0] : [s.weightLb, s.reps];
    case 'bodyweight':
      return [s.reps, 0];
    case 'time':
      return [s.seconds, 0];
    case 'distance':
      return [e.distanceUnit === 'mi' ? Math.round(s.distance * 1609.344) : s.distance, 0];
  }
}

const better = (a: [number, number], b: [number, number]) => a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);

/** One set, with the exercise it belongs to (its type and units say how to read it). */
export interface BestSet {
  entry: SessionEntry;
  set: SetLog;
}
export interface PersonalBest {
  sessionId: string;
  /** The exercise, ignoring capitals and spaces at the ends. */
  exercise: string;
  /** The exercise, plus the band for typed weights: what is compared with what. */
  key: string;
  before: BestSet;
  after: BestSet;
}

/**
 * Each time in the month they beat an earlier best, oldest first. Only the
 * session's best set counts. The first time doing an exercise only sets the
 * mark. Bands and other typed weights compare reps with the same one.
 */
export function listPersonalBests(sessions: Session[], month: string): PersonalBest[] {
  const best = new Map<string, BestSet>();
  const beaten: PersonalBest[] = [];
  const beats = (a: BestSet, b: BestSet) => better(score(a.entry, a.set), score(b.entry, b.set));
  const finished = sessions.filter((s) => s.finishedAt !== null).sort((a, b) => a.startedAt - b.startedAt);
  for (const s of finished) {
    const today = new Map<string, BestSet>();
    for (const entry of s.entries) {
      for (const set of entry.sets) {
        if (!set.done) continue;
        const band = entry.type === 'weight' && entry.weightMode === 'label' ? set.weightLabel.trim().toLowerCase() : '';
        const key = [entry.name.trim().toLowerCase(), entry.type, band].join('|');
        const x = { entry, set };
        if (!today.has(key) || beats(x, today.get(key)!)) today.set(key, x);
      }
    }
    const inMonth = monthOf(dateKey(new Date(s.startedAt))) === month;
    for (const [key, after] of today) {
      const before = best.get(key);
      if (before && !beats(after, before)) continue;
      if (before && inMonth) beaten.push({ sessionId: s.id, exercise: after.entry.name.trim().toLowerCase(), key, before, after });
      best.set(key, after);
    }
  }
  return beaten;
}

/** How many times they beat their own best in the month: at most once per exercise per session. */
export function personalBests(sessions: Session[], month: string): number {
  return new Set(listPersonalBests(sessions, month).map((b) => `${b.sessionId}|${b.exercise}`)).size;
}

export interface Place {
  clientId: string;
  name: string;
  value: number;
  /** 1 = first. People who tie share a place, and the next place is skipped (1, 1, 3). */
  place: number;
}

export interface Leaderboard {
  categories: Record<CategoryId, Place[]>; // first three places, best first
  overall: Place[]; // value = points; everyone with at least one point
}

/** Sorts and gives out places. `tieBreak` separates equal values. */
function rank(rows: Omit<Place, 'place'>[], tieBreak: (clientId: string) => number = () => 0): Place[] {
  const sorted = [...rows].sort((a, b) => b.value - a.value || tieBreak(b.clientId) - tieBreak(a.clientId) || a.name.localeCompare(b.name));
  const places: Place[] = [];
  sorted.forEach((r, i) => {
    const prev = places[i - 1];
    const tied = prev && prev.value === r.value && tieBreak(prev.clientId) === tieBreak(r.clientId);
    places.push({ ...r, place: tied ? prev.place : i + 1 });
  });
  return places;
}

/** The month's board for the clients who are on it. */
export function buildLeaderboard(clients: Client[], sessions: Session[], homework: Homework[], month: string, today = dateKey()): Leaderboard {
  const inMonth = (day: string) => monthOf(day) === month;
  const values = clients
    .filter((c) => c.onLeaderboard)
    .map((c) => {
      const mySessions = sessions.filter((s) => s.clientId === c.id);
      const mine = homework.filter((h) => h.clientId === c.id);
      const now = consistency(mine, month, today);
      const before = consistency(mine, addMonths(month, -1), today);
      const doneDays = (kinds: Homework['kind'][]) => mine.filter((h) => kinds.includes(h.kind)).flatMap((h) => h.doneDates.filter(inMonth));
      const v: Record<CategoryId, number> = {
        consistent: now ?? 0,
        sessions: mySessions.filter((s) => s.finishedAt !== null && inMonth(dateKey(new Date(s.startedAt)))).length,
        homework: doneDays(['exercise', 'cardio']).length,
        food: new Set(doneDays(['food'])).size,
        bests: personalBests(mySessions, month),
        streak: streakWeeks(mine, month, today),
        improved: now !== null && before !== null ? now - before : 0,
      };
      return { clientId: c.id, name: boardName(c), v };
    });

  const categories = {} as Record<CategoryId, Place[]>;
  const points = new Map<string, number>();
  for (const { id } of CATEGORIES) {
    categories[id] = rank(values.filter((x) => x.v[id] > 0).map((x) => ({ clientId: x.clientId, name: x.name, value: x.v[id] }))).filter((p) => p.place <= 3);
    for (const p of categories[id]) points.set(p.clientId, (points.get(p.clientId) ?? 0) + POINTS[p.place - 1]);
  }
  const overall = rank(
    values.filter((x) => points.has(x.clientId)).map((x) => ({ clientId: x.clientId, name: x.name, value: points.get(x.clientId)! })),
    (id) => values.find((x) => x.clientId === id)!.v.consistent,
  );
  return { categories, overall };
}
