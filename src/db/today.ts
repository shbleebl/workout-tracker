import { db, type DayClient } from './db';

/** Local date as "YYYY-MM-DD" (not UTC, so it changes at the iPad's midnight). */
export function dateKey(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dateKey(new Date(y, m - 1, d + days));
}

/** "09:30" → "10:30" (stays within the day). */
export function addMinutes(time: string, minutes: number): string {
  if (!/^\d{2}:\d{2}$/.test(time)) return '';
  const [h, m] = time.split(':').map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + m + minutes);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** "14:05" → "2:05 PM" in the iPad's own style. */
export function formatTime(time: string): string {
  if (!/^\d{2}:\d{2}$/.test(time)) return '';
  const [h, m] = time.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export async function listDay(date: string): Promise<DayClient[]> {
  return (await db.dayClients.where('date').equals(date).toArray()).sort((a, b) => a.position - b.position);
}

/**
 * Adds a client to a day's list, at the end. The start time defaults to the
 * previous client's finish time, and the finish to one hour after that.
 */
export async function addToDay(date: string, clientId: string): Promise<DayClient> {
  return db.transaction('rw', db.dayClients, async () => {
    const list = await listDay(date);
    const last = list[list.length - 1];
    const start = last?.end ?? '';
    const item: DayClient = {
      id: crypto.randomUUID(),
      date,
      clientId,
      position: (last?.position ?? -1) + 1,
      start,
      end: start ? addMinutes(start, 60) : '',
      createdAt: Date.now(),
    };
    await db.dayClients.add(item);
    return item;
  });
}

export function setTimes(id: string, patch: Partial<Pick<DayClient, 'start' | 'end'>>) {
  return db.dayClients.update(id, patch);
}

export function removeFromDay(id: string) {
  return db.dayClients.delete(id);
}

/** Moves an item up (-1) or down (+1) in its day's list. */
export async function moveInDay(id: string, dir: -1 | 1) {
  await db.transaction('rw', db.dayClients, async () => {
    const item = await db.dayClients.get(id);
    if (!item) return;
    const list = await listDay(item.date);
    const i = list.findIndex((x) => x.id === id);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await Promise.all(list.map((x, position) => db.dayClients.update(x.id, { position })));
  });
}

/**
 * Clears lists for days that have passed. Only the list is removed; logged
 * sessions are separate and never touched. Returns how many were removed.
 */
export function clearPastDays(today: string = dateKey()): Promise<number> {
  return db.dayClients.where('date').below(today).delete();
}
