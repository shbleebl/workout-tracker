import type { Session } from '../db/db';
import { addMonths, monthCells, sessionsByDay } from './calendar';

it('lays out a month with day 1 on its weekday', () => {
  const dec = monthCells('2026-12'); // December 1, 2026 is a Tuesday
  expect(dec.slice(0, 3)).toEqual([null, null, '2026-12-01']);
  expect(dec[dec.length - 1]).toBe('2026-12-31');
  expect(monthCells('2026-02')).toHaveLength(28); // starts on a Sunday
  expect(monthCells('2028-02').filter(Boolean)).toHaveLength(29); // leap year
});

it('moves between months across a year end', () => {
  expect(addMonths('2026-12', 1)).toBe('2027-01');
  expect(addMonths('2026-01', -1)).toBe('2025-12');
});

it('groups finished sessions by the day they started', () => {
  const s = (id: string, start: Date, finished = true) => ({ id, startedAt: start.getTime(), finishedAt: finished ? start.getTime() + 36e5 : null }) as Session;
  const days = sessionsByDay([
    s('late', new Date(2026, 11, 14, 23, 45)), // finishes after midnight: still the 14th
    s('open', new Date(2026, 11, 15, 9), false),
    s('early', new Date(2026, 11, 14, 8)),
  ]);
  expect([...days.keys()]).toEqual(['2026-12-14']);
  expect(days.get('2026-12-14')!.map((x) => x.id)).toEqual(['early', 'late']);
});
