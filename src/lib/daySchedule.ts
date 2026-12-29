/**
 * Works out breaks, and what's happening now, from the start and finish times
 * on a day's list. Nothing here is stored: change a time and it's worked out again.
 */

interface Row {
  id: string;
  start: string; // "HH:MM" or ''
  end: string;
}
export interface Slot {
  id: string;
  start: number; // minutes since midnight
  /** null when the finish is missing, or isn't after the start. */
  end: number | null;
}
export interface Break {
  start: number;
  end: number;
  /** The row that ends the break, so the list can show the break just above it. */
  beforeId: string;
}

const toMinutes = (t: string) => (/^\d{2}:\d{2}$/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null);

/** 750 → "12:30" */
export const toTime = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** 90 → "1 h 30 min", 60 → "1 h", 25 → "25 min" */
export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h ? `${h} h` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' ');
}

/** True when both times are set but the finish isn't after the start (often AM/PM mixed up). */
export function finishBeforeStart(r: Pick<Row, 'start' | 'end'>): boolean {
  const start = toMinutes(r.start);
  const end = toMinutes(r.end);
  return start !== null && end !== null && end <= start;
}

/** Rows with a start time, earliest first (whatever order the list is in). */
export function toSlots(rows: Row[]): Slot[] {
  return rows
    .flatMap((r) => {
      const start = toMinutes(r.start);
      const end = toMinutes(r.end);
      return start === null ? [] : [{ id: r.id, start, end: end !== null && end > start ? end : null }];
    })
    .sort((a, b) => a.start - b.start || (a.end ?? 0) - (b.end ?? 0));
}

/**
 * Every gap between clients, however short. A break ends at the next client's
 * start, so that client's finish isn't needed; but after a client with no
 * finish we can't tell when a break would begin. Overlaps are one busy stretch.
 */
export function findBreaks(rows: Row[]): Break[] {
  const breaks: Break[] = [];
  let busyUntil: number | null = null;
  for (const s of toSlots(rows)) {
    if (busyUntil !== null && s.start > busyUntil) breaks.push({ start: busyUntil, end: s.start, beforeId: s.id });
    busyUntil = s.end === null ? null : Math.max(busyUntil ?? 0, s.end);
  }
  return breaks;
}

export type DayStatus =
  | { kind: 'busy'; current: Slot[]; nextBreak: Break | null; dayEnds: number | null }
  | { kind: 'free'; onBreak: boolean; next: Slot }
  | { kind: 'done' };

/**
 * What's happening at `now` (minutes since midnight); null when no one has a
 * start time yet. Someone with no finish counts as here until the next client.
 */
export function dayStatus(rows: Row[], now: number): DayStatus | null {
  const slots = toSlots(rows);
  if (slots.length === 0) return null;
  const started = slots.filter((s) => s.start <= now);
  const current = started.filter((s) => (s.end === null ? s === started[started.length - 1] : now < s.end));
  if (current.length)
    return {
      kind: 'busy',
      current,
      nextBreak: findBreaks(rows).find((b) => b.start > now) ?? null,
      dayEnds: slots[slots.length - 1].end === null ? null : Math.max(...slots.map((s) => s.end ?? 0)),
    };
  const next = slots.find((s) => s.start > now);
  return next ? { kind: 'free', onBreak: started.length > 0, next } : { kind: 'done' };
}
