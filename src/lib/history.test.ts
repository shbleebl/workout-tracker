import type { Session, SessionEntry, SetLog } from '../db/db';
import { exerciseHistory, formatSetShort } from './history';

const set = (over: Partial<SetLog> = {}): SetLog => ({ reps: 8, weightLb: 135, weightLabel: '', seconds: 30, distance: 1, done: true, ...over });
const entry = (name: string, sets: SetLog[], over: Partial<SessionEntry> = {}): SessionEntry => ({
  exerciseId: `ex-${name}`,
  name,
  type: 'weight',
  weightMode: 'lb',
  distanceUnit: 'mi',
  notes: '',
  restSeconds: 0,
  groupId: null,
  sets,
  ...over,
});
const session = (day: number, entries: SessionEntry[]): Session => ({
  id: `s${day}`,
  clientId: 'c1',
  programId: 'p1',
  programName: 'Day A',
  startedAt: day * 86_400_000,
  finishedAt: day * 86_400_000 + 1,
  notes: '',
  todoText: '',
  entries,
  supersets: [],
  groupSessionId: null,
  groupName: '',
  groupPosition: 0,
  createdAt: 0,
  updatedAt: 0,
});

it('formats a set briefly for each type', () => {
  expect(formatSetShort({ type: 'weight', weightMode: 'lb', distanceUnit: 'mi' }, set({ weightLb: 142, reps: 6 }))).toBe('142×6');
  expect(formatSetShort({ type: 'weight', weightMode: 'label', distanceUnit: 'mi' }, set({ weightLabel: 'Red band', reps: 12 }))).toBe('Red band×12');
  expect(formatSetShort({ type: 'bodyweight', weightMode: 'lb', distanceUnit: 'mi' }, set({ reps: 15 }))).toBe('15');
  expect(formatSetShort({ type: 'time', weightMode: 'lb', distanceUnit: 'mi' }, set({ seconds: 45 }))).toBe('0:45');
  expect(formatSetShort({ type: 'distance', weightMode: 'lb', distanceUnit: 'm' }, set({ distance: 400 }))).toBe('400 m');
});

it('gives the last three earlier sessions with the exercise, newest first', () => {
  const sessions = [1, 2, 3, 4, 5].map((d) => session(d, [entry('Squat', [set({ weightLb: 100 + d })])]));
  sessions.push(session(6, [entry('Bench', [set()])])); // no squat that day
  const current = entry('Squat', [set()]);
  const h = exerciseHistory(current, sessions, 7 * 86_400_000);
  expect(h.map((x) => x.summary)).toEqual(['105×8', '104×8', '103×8']);
  // Sessions on or after the one being viewed are left out
  expect(exerciseHistory(current, sessions, 3 * 86_400_000).map((x) => x.summary)).toEqual(['102×8', '101×8']);
});

it('shows only ticked sets, and skips sessions with none ticked', () => {
  const s1 = session(1, [entry('Squat', [set({ weightLb: 100 }), set({ weightLb: 110, done: false })])]);
  const s2 = session(2, [entry('Squat', [set({ weightLb: 120, done: false }), set({ weightLb: 125, done: false })])]);
  const h = exerciseHistory(entry('Squat', []), [s1, s2], 10 * 86_400_000);
  expect(h.map((x) => x.summary)).toEqual(['100×8']);
});

it('matches the same exercise name from another program', () => {
  const other = session(1, [entry('back squat ', [set({ weightLb: 150 })], { exerciseId: 'different' })]);
  expect(exerciseHistory(entry('Back squat', []), [other], 5 * 86_400_000).map((x) => x.summary)).toEqual(['150×8']);
});
