import type { Client, Homework, Session, SetLog } from '../db/db';
import { addDays } from '../db/today';
import { buildLeaderboard } from './leaderboard';
import type { Ctx } from './picture';
import { buildSnapshot, drawSnapshot, snapshotHeight, type Snapshot } from './snapshot';

const client = (id: string, name: string): Client => ({ id, name, notes: 'Bad knee', archived: 0, createdAt: 0, updatedAt: 0, onLeaderboard: true });
const alex = client('a', 'Alex Sample');
const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));
const session = (month: number, day: number, weightLb: number, reps: number, clientId = 'a'): Session => {
  const set: SetLog = { weightLb, reps, weightLabel: '', seconds: 0, distance: 0, done: true };
  const entry = { exerciseId: 'x', name: 'Squat', type: 'weight', weightMode: 'lb', distanceUnit: 'mi', notes: 'Seat 4', restSeconds: 0, groupId: null, sets: [set] };
  return { id: `${clientId}${month}-${day}`, clientId, startedAt: new Date(2026, month - 1, day, 9).getTime(), finishedAt: 1, notes: 'Private', entries: [entry] } as unknown as Session;
};
const food = (doneDates: string[], change: Partial<Homework> = {}): Homework => ({
  id: 'h', clientId: 'a', kind: 'food', title: 'Track food', details: '', startDate: '2026-11-01', endDate: null, weekdays: [0, 1, 2, 3, 4, 5, 6],
  extra: false, doneDates, createdAt: 0, updatedAt: 0, ...change,
});

function draw(s: Snapshot, options = { message: '', showPlaces: false }) {
  const words: string[] = [];
  const nothing = () => {};
  const ctx = {
    fillText: (t: string) => words.push(t),
    measureText: (t: string) => ({ width: [...t].length * 10 }),
    fillRect: nothing, beginPath: nothing, roundRect: nothing, fill: nothing, stroke: nothing,
    createLinearGradient: () => ({ addColorStop: nothing }), shadowColor: '', shadowBlur: 0, shadowOffsetY: 0,
    font: '', fillStyle: '', strokeStyle: '', lineWidth: 0, textAlign: 'left', textBaseline: 'alphabetic',
  } as unknown as Ctx;
  drawSnapshot(ctx, s, options);
  return { words, height: snapshotHeight(ctx, s, options) };
}

const sessions = [session(11, 20, 135, 8), session(12, 1, 140, 8), session(12, 3, 145, 6), session(12, 5, 100, 5), session(12, 5, 500, 5, 'b')];
const homework = [food([...days('2026-11-01', 15), ...days('2026-12-01', 8)]), food(['2026-12-04'], { id: 'e', kind: 'cardio', weekdays: [], extra: true, startDate: '2026-12-04' })];

it('sums up one client’s month, and only theirs', () => {
  const s = buildSnapshot(alex, sessions, homework, '2026-12', null, '2026-12-11');
  expect(s.numbers).toEqual([
    { label: 'Sessions', value: '3', detail: 'up 2 on last month' },
    { label: 'Homework done', value: '80%', detail: 'up from 50% last month' },
    { label: 'Extra work', value: '1', detail: 'On top of the plan' },
    { label: 'Food tracked', value: '8 days', detail: '' }, // down on last month: not mentioned
  ]);
  // One line for the exercise: from where the month started to the best it reached
  expect(s.bests).toEqual([{ name: 'Squat', before: '135 lb × 8', after: '145 lb × 6' }]);
  expect(s.finished).toBe(false);
  const day = (d: string) => s.days.find((x) => x?.day === d);
  expect(day('2026-12-03')).toEqual({ day: '2026-12-03', trained: true, homework: 'all' });
  expect(day('2026-12-09')).toEqual({ day: '2026-12-09', trained: false, homework: null }); // missed: left blank
});

it('never draws notes, and leaves empty parts out', () => {
  const { words, height } = draw(buildSnapshot(alex, sessions, homework, '2026-12', null, '2027-01-02'), { message: 'Great month!\nKeep going', showPlaces: false });
  expect(words).toEqual(expect.arrayContaining(['Alex Sample', 'December 2026', 'Great month!', 'Keep going', 'Personal bests', '135 lb × 8 → 145 lb × 6']));
  expect(words.join('|')).not.toMatch(/Private|Seat 4|Bad knee|Leaderboard/);
  const quiet = draw(buildSnapshot(alex, [sessions[0]], [], '2026-11', null, '2026-12-11'));
  expect(quiet.words).not.toContain('Personal bests');
  expect(quiet.words).not.toContain('Homework done');
  expect(quiet.height).toBeLessThan(height);
});

it('adds leaderboard places only when asked', () => {
  const board = buildLeaderboard([alex, client('b', 'Blair Sample')], sessions, homework, '2026-12', '2026-12-11');
  const s = buildSnapshot(alex, sessions, homework, '2026-12', board, '2026-12-11');
  expect(s.places).toEqual(expect.arrayContaining(['1st overall', '1st · Most sessions']));
  expect(draw(s).words).not.toContain('1st overall');
  const shown = draw(s, { message: '', showPlaces: true }).words;
  expect(shown).toContain('1st overall');
  expect(shown.join('|')).not.toContain('Blair');
});
