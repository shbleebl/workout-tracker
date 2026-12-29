import { db, type Homework, type HomeworkKind } from './db';
import { addDays, dateKey } from './today';

export interface HomeworkInput {
  kind: HomeworkKind;
  title: string;
  details: string;
  startDate: string;
  endDate: string | null;
  /** 0 = Sunday. Empty = one day only (startDate). */
  weekdays: number[];
}

function clean(input: HomeworkInput): HomeworkInput {
  const title = input.title.trim();
  if (!title) throw new Error('Type what to do');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) throw new Error('Pick a date');
  const weekdays = [...new Set(input.weekdays)].sort();
  const endDate = weekdays.length ? input.endDate || null : null;
  if (endDate && endDate < input.startDate) throw new Error('The last day is before the first day');
  return { kind: input.kind, title, details: input.details.trim(), startDate: input.startDate, endDate, weekdays };
}

/** A client's homework, in the order it was added. */
export async function listHomework(clientId: string): Promise<Homework[]> {
  return (await db.homework.where('clientId').equals(clientId).toArray()).sort(
    (a, b) => a.createdAt - b.createdAt || a.startDate.localeCompare(b.startDate),
  );
}

/** Adds homework. `extra` is something they did that wasn't assigned: one day, already done. */
export async function addHomework(clientId: string, input: HomeworkInput, extra = false): Promise<Homework> {
  const now = Date.now();
  const c = clean(extra ? { ...input, weekdays: [] } : input);
  const item: Homework = {
    ...c,
    id: crypto.randomUUID(),
    clientId,
    extra,
    doneDates: extra ? [c.startDate] : [],
    createdAt: now,
    updatedAt: now,
  };
  await db.homework.add(item);
  return item;
}

/**
 * Changes homework. New weekdays only apply from today: the old plan ends
 * yesterday and a new one takes over, so past days keep what was asked then.
 */
export async function updateHomework(id: string, input: HomeworkInput): Promise<void> {
  const c = clean(input);
  await db.transaction('rw', db.homework, async () => {
    const old = await db.homework.get(id);
    if (!old) return;
    const now = Date.now();
    const today = dateKey();
    const daysChanged = c.weekdays.join() !== old.weekdays.join();
    if (old.weekdays.length && c.weekdays.length && daysChanged && old.startDate < today && !(c.endDate && c.endDate < today)) {
      await db.homework.put({
        ...old,
        kind: c.kind,
        title: c.title,
        details: c.details,
        endDate: addDays(today, -1),
        doneDates: old.doneDates.filter((d) => d < today),
        updatedAt: now,
      });
      await db.homework.add({
        ...old,
        ...c,
        id: crypto.randomUUID(),
        startDate: today,
        doneDates: old.doneDates.filter((d) => d >= today),
        createdAt: now,
        updatedAt: now,
      });
      return;
    }
    // Moving one-day homework takes its tick along, unless it moves to the future.
    const moved = c.weekdays.length === 0 && c.startDate !== old.startDate;
    const doneDates = moved ? (old.doneDates.length && c.startDate <= today ? [c.startDate] : []) : old.doneDates;
    await db.homework.put({ ...old, ...c, doneDates, updatedAt: now });
  });
}

/** Stops repeating homework from today on. Earlier days and their ticks stay. */
export async function stopHomework(id: string): Promise<void> {
  await db.homework.update(id, { endDate: addDays(dateKey(), -1), updatedAt: Date.now() });
}

export async function deleteHomework(id: string): Promise<void> {
  await db.homework.delete(id);
}

/** Ticks (or unticks) homework for some days, in one go so quick taps never overwrite each other. */
export async function setHomeworkDone(changes: { id: string; days: string[] }[], done: boolean): Promise<void> {
  await db.transaction('rw', db.homework, async () => {
    for (const { id, days } of changes) {
      const h = await db.homework.get(id);
      if (!h) continue;
      const rest = h.doneDates.filter((d) => !days.includes(d));
      await db.homework.update(id, { doneDates: done ? [...rest, ...days].sort() : rest, updatedAt: Date.now() });
    }
  });
}
