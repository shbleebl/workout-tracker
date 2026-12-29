import type { SessionEntry } from '../db/db';

/**
 * Which set to point out as the one to do next. Goes in the order they're done
 * on screen (a superset round by round), from after the last ticked set, so
 * skipping an exercise doesn't leave the highlight stuck on it. Null when all
 * are ticked. Entries of a superset sit next to each other.
 */
export function nextSet(entries: SessionEntry[]): { entry: number; set: number } | null {
  const order: { entry: number; set: number }[] = [];
  for (let i = 0; i < entries.length; ) {
    let end = i + 1;
    const groupId = entries[i].groupId;
    while (groupId && entries[end]?.groupId === groupId) end++;
    const rounds = Math.max(...entries.slice(i, end).map((e) => e.sets.length));
    for (let set = 0; set < rounds; set++) for (let entry = i; entry < end; entry++) if (entries[entry].sets[set]) order.push({ entry, set });
    i = end;
  }
  const done = (x: { entry: number; set: number }) => entries[x.entry].sets[x.set].done;
  const last = order.findLastIndex(done);
  return order.slice(last + 1)[0] ?? order.find((x) => !done(x)) ?? null;
}
