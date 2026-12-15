import { db } from './db';
import { addDays, addMinutes, addToDay, clearPastDays, dateKey, listDay, moveInDay, setTimes } from './today';

beforeEach(async () => {
  await Promise.all([db.dayClients.clear(), db.sessions.clear()]);
});

it('uses the local date and steps across month and year ends', () => {
  expect(dateKey(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
});

it('adds minutes without passing midnight', () => {
  expect(addMinutes('09:30', 60)).toBe('10:30');
  expect(addMinutes('23:30', 60)).toBe('23:59');
  expect(addMinutes('', 60)).toBe('');
});

it('starts each new client when the previous one finishes', async () => {
  const day = '2026-12-14';
  const a = await addToDay(day, 'c1');
  expect(a).toMatchObject({ start: '', end: '', position: 0 });
  await setTimes(a.id, { start: '08:00', end: '09:00' });
  const b = await addToDay(day, 'c2');
  expect(b).toMatchObject({ start: '09:00', end: '10:00', position: 1 });
  await addToDay(addDays(day, 1), 'c3'); // tomorrow is separate
  expect((await listDay(day)).map((x) => x.clientIds[0])).toEqual(['c1', 'c2']);
});

it('reorders within a day', async () => {
  const day = '2026-12-14';
  await addToDay(day, 'c1');
  await addToDay(day, 'c2');
  const c = await addToDay(day, 'c3');
  await moveInDay(c.id, -1);
  expect((await listDay(day)).map((x) => x.clientIds[0])).toEqual(['c1', 'c3', 'c2']);
  await moveInDay(c.id, -1);
  await moveInDay(c.id, -1); // already first: no change
  expect((await listDay(day)).map((x) => x.clientIds[0])).toEqual(['c3', 'c1', 'c2']);
});

it('clears past days only, and never touches sessions', async () => {
  await addToDay('2026-12-13', 'c1');
  await addToDay('2026-12-14', 'c2');
  await addToDay('2026-12-15', 'c3');
  await db.sessions.add({ id: 's1', clientId: 'c1' } as never);
  expect(await clearPastDays('2026-12-14')).toBe(1);
  expect((await db.dayClients.toArray()).map((x) => x.date).sort()).toEqual(['2026-12-14', '2026-12-15']);
  expect(await db.sessions.count()).toBe(1);
});
