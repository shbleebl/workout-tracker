import type { Session } from '../db/db';
import { dateKey } from '../db/today';

/** A month as "YYYY-MM", e.g. "2026-12". */
export const monthOf = (day: string) => day.slice(0, 7);

const parts = (month: string) => month.split('-').map(Number) as [number, number];

export function addMonths(month: string, n: number): string {
  const [y, m] = parts(month);
  return monthOf(dateKey(new Date(y, m - 1 + n, 1)));
}

/** The month's days as "YYYY-MM-DD", with nulls first so day 1 lands on its weekday (weeks start on Sunday). */
export function monthCells(month: string): (string | null)[] {
  const [y, m] = parts(month);
  const blanks = new Date(y, m - 1, 1).getDay();
  const count = new Date(y, m, 0).getDate();
  return [...Array<null>(blanks).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
}

export function monthTitle(month: string): string {
  const [y, m] = parts(month);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function dayTitle(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

/** Finished sessions by the day they started, earliest first within a day. */
export function sessionsByDay(sessions: Session[]): Map<string, Session[]> {
  const days = new Map<string, Session[]>();
  for (const s of [...sessions].sort((a, b) => a.startedAt - b.startedAt)) {
    if (s.finishedAt === null) continue;
    const key = dateKey(new Date(s.startedAt));
    days.set(key, [...(days.get(key) ?? []), s]);
  }
  return days;
}
