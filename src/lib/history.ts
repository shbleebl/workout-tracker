import type { Session, SessionEntry, SetLog } from '../db/db';
import { formatDuration, formatNumber } from './format';

export interface HistoryItem {
  sessionId: string;
  date: number;
  /** e.g. "140×8, 140×8, 145×6" */
  summary: string;
}

/** One set in a few characters: "140×8", "Red band×12", "10", "0:45", "1.5 mi". */
export function formatSetShort(entry: Pick<SessionEntry, 'type' | 'weightMode' | 'distanceUnit'>, set: SetLog): string {
  switch (entry.type) {
    case 'weight':
      return `${entry.weightMode === 'label' ? set.weightLabel || '?' : formatNumber(set.weightLb)}×${set.reps}`;
    case 'bodyweight':
      return String(set.reps);
    case 'time':
      return formatDuration(set.seconds);
    case 'distance':
      return `${formatNumber(set.distance)} ${entry.distanceUnit}`;
  }
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The last `limit` sessions (before `before`) that included this exercise,
 * newest first. An exercise matches by its program exercise or by the same
 * name, so "Squat" in Day A and Day B share history. Only ticked sets are
 * shown, and a session where none of its sets were ticked is skipped.
 */
export function exerciseHistory(entry: SessionEntry, sessions: Session[], before: number, limit = 3): HistoryItem[] {
  const items: HistoryItem[] = [];
  const past = sessions.filter((s) => s.startedAt < before).sort((a, b) => b.startedAt - a.startedAt);
  for (const s of past) {
    const match = s.entries.find((e) => e.exerciseId === entry.exerciseId) ?? s.entries.find((e) => sameName(e.name, entry.name));
    if (!match) continue;
    const ticked = match.sets.filter((x) => x.done);
    if (ticked.length === 0) continue;
    items.push({ sessionId: s.id, date: s.startedAt, summary: ticked.map((x) => formatSetShort(match, x)).join(', ') });
    if (items.length === limit) break;
  }
  return items;
}

export function formatHistoryDate(t: number): string {
  return new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}
