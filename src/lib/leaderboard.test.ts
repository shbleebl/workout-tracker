import type { Client, Homework, Session, SessionEntry, SetLog } from '../db/db';
import { addDays } from '../db/today';
import { boardName, buildLeaderboard, consistency, personalBests, streakWeeks } from './leaderboard';

const client = (id: string, name: string, extra: Partial<Client> = {}): Client => ({ id, name, notes: '', archived: 0, createdAt: 0, updatedAt: 0, onLeaderboard: true, ...extra });
const hw = (clientId: string, change: Partial<Homework>): Homework => ({
  id: Math.random().toString(), clientId, kind: 'food', title: 'x', details: '', startDate: '2026-12-01', endDate: null, weekdays: [0, 1, 2, 3, 4, 5, 6],
  extra: false, doneDates: [], createdAt: 0, updatedAt: 0, ...change,
});
const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));
const set = (weightLb: number, reps: number, more: Partial<SetLog> = {}): SetLog => ({ weightLb, reps, weightLabel: '', seconds: 0, distance: 0, done: true, ...more });
const entry = (name: string, sets: SetLog[], more: Partial<SessionEntry> = {}): SessionEntry => ({
  exerciseId: name, name, type: 'weight', weightMode: 'lb', distanceUnit: 'mi', notes: '', restSeconds: 0, groupId: null, sets, ...more,
});
const session = (clientId: string, month: number, day: number, entries: SessionEntry[] = [], finished = true) =>
  ({ id: `${clientId}${month}-${day}`, clientId, startedAt: new Date(2026, month - 1, day, 9).getTime(), finishedAt: finished ? 1 : null, entries }) as Session;

it('shortens names, or uses the nickname', () => {
  expect(boardName({ name: 'Alex Sample' })).toBe('Alex S.');
  expect(boardName({ name: 'Alex' })).toBe('Alex');
  expect(boardName({ name: 'Alex Sample', nickname: ' Tiger ' })).toBe('Tiger');
});

describe('consistency', () => {
  it('is the share of due homework done; today counts only once ticked', () => {
    const h = hw('a', { doneDates: days('2026-12-01', 6) });
    expect(consistency([h], '2026-12', '2026-12-09')).toBe(75); // 6 of 8, the 9th isn't over
    expect(consistency([{ ...h, doneDates: [...h.doneDates, '2026-12-09'] }], '2026-12', '2026-12-09')).toBe(78); // 7 of 9
  });
  it('needs at least 4 due, and leaves extras out', () => {
    expect(consistency([hw('a', { doneDates: days('2026-12-01', 3) })], '2026-12', '2026-12-04')).toBeNull();
    expect(consistency([hw('a', { extra: true, weekdays: [], doneDates: ['2026-12-01'] })], '2026-12', '2026-12-31')).toBeNull();
  });
});

it('counts full weeks in a row with everything done', () => {
  // Weeks run Sunday to Saturday: Nov 29–Dec 5, Dec 6–12, Dec 13–19, Dec 20–26
  const h = hw('a', { startDate: '2026-11-29', doneDates: days('2026-11-29', 28) });
  expect(streakWeeks([h], '2026-12', '2026-12-29')).toBe(4);
  expect(streakWeeks([{ ...h, doneDates: h.doneDates.filter((d) => d !== '2026-12-08') }], '2026-12', '2026-12-29')).toBe(2);
  expect(streakWeeks([{ ...h, doneDates: h.doneDates.filter((d) => d !== '2026-12-26') }], '2026-12', '2026-12-29')).toBe(0);
  // Homework that stopped can't keep winning in later months
  expect(streakWeeks([{ ...h, endDate: '2026-12-26' }], '2027-01', '2027-02-10')).toBe(0);
  // A week with nothing due is skipped, not a miss
  const mon = (d: string) => hw('a', { startDate: d, weekdays: [], doneDates: [d] });
  expect(streakWeeks([mon('2026-12-07'), mon('2026-12-21')], '2026-12', '2026-12-29')).toBe(2);
});

describe('personal bests', () => {
  it('counts beating an earlier best: heavier, or more reps at the best weight', () => {
    const list = [
      session('a', 11, 2, [entry('Squat', [set(100, 8)])]), // first time only sets the mark
      session('a', 12, 1, [entry('squat ', [set(100, 9), set(100, 10)])]), // more reps: 1
      session('a', 12, 3, [entry('Squat', [set(95, 20)])]), // lighter: no
      session('a', 12, 5, [entry('Squat', [set(105, 3), set(110, 2)]), entry('Row', [set(50, 8)])]), // heavier: 1
      session('a', 12, 7, [entry('Squat', [set(200, 1, { done: false })])]), // not ticked
      session('a', 12, 9, [entry('Squat', [set(200, 1)])], false), // not finished
    ];
    expect(personalBests([...list].reverse(), '2026-12')).toBe(2);
    expect(personalBests(list, '2026-11')).toBe(0);
  });
  it('compares bands with the same band, and works for reps, time and distance', () => {
    const band = (label: string, reps: number) => entry('Curl', [set(0, reps, { weightLabel: label })], { weightMode: 'label' });
    const other = (reps: number, seconds: number, distance: number, unit: 'mi' | 'm') => [
      entry('Push-up', [set(0, reps)], { type: 'bodyweight' }),
      entry('Plank', [set(0, 0, { seconds })], { type: 'time' }),
      entry('Run', [set(0, 0, { distance })], { type: 'distance', distanceUnit: unit }),
    ];
    const first = session('a', 12, 1, [band('Red', 10), ...other(10, 30, 1, 'mi')]);
    expect(personalBests([first, session('a', 12, 2, [band('Blue', 12), ...other(10, 30, 1500, 'm')])], '2026-12')).toBe(0);
    expect(personalBests([first, session('a', 12, 2, [band('red', 12), ...other(11, 31, 1700, 'm')])], '2026-12')).toBe(4);
  });
});

it('gives places, shares ties, adds up points and breaks a tie on consistency', () => {
  const clients = [client('a', 'Alex Sample'), client('b', 'Blair Sample'), client('c', 'Casey Sample'), client('d', 'Devon Sample', { onLeaderboard: undefined })];
  const sessions = [
    ...[1, 2, 3].flatMap((d) => [session('a', 12, d), session('b', 12, d)]),
    session('c', 12, 1),
    session('c', 11, 30), // another month
    ...[1, 2, 3, 4, 5].map((d) => session('d', 12, d)), // not on the board
  ];
  const homework = [
    hw('a', { kind: 'other', doneDates: days('2026-12-02', 8) }), // 80%, no streak: the 1st was missed
    hw('b', { kind: 'other', doneDates: days('2026-12-02', 5) }), // 50%
    hw('c', { kind: 'cardio', weekdays: [], extra: true, doneDates: ['2026-12-01'] }),
  ];
  const board = buildLeaderboard(clients, sessions, homework, '2026-12', '2026-12-11');
  expect(board.categories.sessions.map((p) => [p.name, p.value, p.place])).toEqual([['Alex S.', 3, 1], ['Blair S.', 3, 1], ['Casey S.', 1, 3]]);
  expect(board.categories.consistent.map((p) => [p.name, p.value])).toEqual([['Alex S.', 80], ['Blair S.', 50]]);
  expect(board.categories.food).toEqual([]);
  // Alex 3+3, Blair 3+2, Casey 1+3
  expect(board.overall.map((p) => [p.name, p.value, p.place])).toEqual([['Alex S.', 6, 1], ['Blair S.', 5, 2], ['Casey S.', 4, 3]]);

  const clear = buildLeaderboard(clients.slice(0, 2), [session('b', 12, 1)], [homework[0], homework[1]], '2026-12', '2026-12-11');
  expect(clear.overall.map((p) => [p.name, p.value, p.place])).toEqual([['Blair S.', 5, 1], ['Alex S.', 3, 2]]);
  // Same points: the more consistent one wins
  const even = buildLeaderboard(clients.slice(0, 2), [session('b', 12, 1)], [homework[0]], '2026-12', '2026-12-11');
  expect(even.overall.map((p) => [p.name, p.value, p.place])).toEqual([['Alex S.', 3, 1], ['Blair S.', 3, 2]]);
});

it('most improved compares with last month', () => {
  const h = hw('a', { startDate: '2026-11-01', doneDates: [...days('2026-11-01', 15), ...days('2026-12-01', 8)] }); // 50% then 80%
  const board = buildLeaderboard([client('a', 'Alex Sample')], [], [h], '2026-12', '2026-12-11');
  expect(board.categories.improved[0].value).toBe(30);
});
