import { db, type Session } from './db';
import { addHomework, listHomework, setHomeworkDone, stopHomework, updateHomework, type HomeworkInput } from './homework';
import { dayMark, dueOn, homeworkOn, repeatLabel, sinceLastTime } from '../lib/homeworkDays';

beforeEach(async () => {
  await db.homework.clear();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 28, 10) }); // a Monday
});
afterEach(() => vi.useRealTimers());

const walk: HomeworkInput = { kind: 'cardio', title: ' Walk 20 min ', details: '', startDate: '2026-12-14', endDate: null, weekdays: [5, 1, 3] };
const once: HomeworkInput = { ...walk, title: 'Core circuit', startDate: '2026-12-18', weekdays: [] };
const dec = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `2026-12-${String(from + i).padStart(2, '0')}`);

it('is due on its weekdays between the first and last day', async () => {
  const h = await addHomework('c1', { ...walk, endDate: '2026-12-21' });
  expect(h.title).toBe('Walk 20 min');
  expect(repeatLabel(h)).toBe('Mon, Wed, Fri');
  expect(dec(7, 31).filter((d) => dueOn(h, d))).toEqual(['2026-12-14', '2026-12-16', '2026-12-18', '2026-12-21']);
  const o = await addHomework('c1', once);
  expect(dec(7, 31).filter((d) => dueOn(o, d))).toEqual(['2026-12-18']);
});

it('checks what was typed', async () => {
  await expect(addHomework('c1', { ...walk, title: ' ' })).rejects.toThrow('Type what to do');
  await expect(addHomework('c1', { ...walk, startDate: '' })).rejects.toThrow('Pick a date');
  await expect(addHomework('c1', { ...walk, endDate: '2026-12-01' })).rejects.toThrow(/last day is before/);
});

it('marks a day all, some or none done', async () => {
  const a = await addHomework('c1', walk);
  const b = await addHomework('c1', once);
  const mark = async () => dayMark(await listHomework('c1'), '2026-12-18');
  expect(dayMark(await listHomework('c1'), '2026-12-15')).toBeNull();
  expect(await mark()).toBe('none');
  await setHomeworkDone([{ id: a.id, days: ['2026-12-18'] }], true);
  expect(await mark()).toBe('some');
  // Quick taps at the same time are all kept
  await Promise.all([setHomeworkDone([{ id: b.id, days: ['2026-12-18'] }], true), setHomeworkDone([{ id: a.id, days: ['2026-12-16'] }], true)]);
  expect(await mark()).toBe('all');
  expect((await db.homework.get(a.id))!.doneDates).toEqual(['2026-12-16', '2026-12-18']);
  await setHomeworkDone([{ id: a.id, days: ['2026-12-18'] }], false);
  expect(await mark()).toBe('some');
});

it('new weekdays apply from today and leave past days alone', async () => {
  const h = await addHomework('c1', walk);
  await setHomeworkDone([{ id: h.id, days: ['2026-12-25', '2026-12-28'] }], true);
  await updateHomework(h.id, { ...walk, title: 'Walk 30 min', weekdays: [2, 4] });
  const list = await listHomework('c1');
  expect(list.map((x) => [x.title, x.startDate, x.endDate, x.doneDates])).toEqual([
    ['Walk 30 min', '2026-12-14', '2026-12-27', ['2026-12-25']],
    ['Walk 30 min', '2026-12-28', null, ['2026-12-28']],
  ]);
  expect(dec(21, 31).filter((d) => list.some((x) => dueOn(x, d)))).toEqual(['2026-12-21', '2026-12-23', '2026-12-25', '2026-12-29', '2026-12-31']);
  // Already ticked today, so it still shows today
  expect(homeworkOn(list, '2026-12-28')).toHaveLength(1);
});

it('other edits change it in place; stopping keeps the past', async () => {
  const h = await addHomework('c1', walk);
  await updateHomework(h.id, { ...walk, details: 'Hills' });
  expect(await db.homework.count()).toBe(1);
  await stopHomework(h.id);
  const [stopped] = await listHomework('c1');
  expect(stopped).toMatchObject({ details: 'Hills', endDate: '2026-12-27' });
  expect([dueOn(stopped, '2026-12-25'), dueOn(stopped, '2026-12-28')]).toEqual([true, false]);
  // Moving a ticked one-day item takes the tick along, but not to the future
  const o = await addHomework('c1', once);
  await setHomeworkDone([{ id: o.id, days: ['2026-12-18'] }], true);
  await updateHomework(o.id, { ...once, startDate: '2026-12-19' });
  expect((await db.homework.get(o.id))!.doneDates).toEqual(['2026-12-19']);
  await updateHomework(o.id, { ...once, startDate: '2026-12-30' });
  expect((await db.homework.get(o.id))!.doneDates).toEqual([]);
});

it('since last time: back to the last session but at least a week, up to yesterday, without extras', async () => {
  const at = (id: string, day: number, finished = true) =>
    ({ id, startedAt: new Date(2026, 11, day, 9).getTime(), finishedAt: finished ? 1 : null }) as Session;
  const now = at('now', 28, false);
  await addHomework('c1', walk);
  await addHomework('c1', once);
  await addHomework('c1', { ...once, title: 'Bike ride', startDate: '2026-12-26' }, true);
  const list = await listHomework('c1');
  const show = (sessions: Session[], current = now) => sinceLastTime(list, sessions, current).rows.map((x) => [x.homework.title, ...x.days.map((d) => d.slice(8))]);
  // Seen two days ago: still the whole week (21 to 27)
  expect(show([now, at('b', 26), at('a', 16)])).toEqual([['Walk 20 min', '21', '23', '25']]);
  // Last seen longer ago: back to that day
  expect(show([now, at('a', 16)])).toEqual([['Walk 20 min', '16', '18', '21', '23', '25'], ['Core circuit', '18']]);
  // First session ever: everything so far
  expect(show([now])).toEqual([['Walk 20 min', '14', '16', '18', '21', '23', '25'], ['Core circuit', '18']]);
  // An earlier session the same day doesn't hide what's still to ask
  expect(show([now, { ...at('c', 28), startedAt: now.startedAt - 1 }])).toEqual([['Walk 20 min', '21', '23', '25']]);
});

it('something extra is one day and already done', async () => {
  expect(await addHomework('c1', { ...walk, startDate: '2026-12-26' }, true)).toMatchObject({ extra: true, weekdays: [], endDate: null, doneDates: ['2026-12-26'] });
});
