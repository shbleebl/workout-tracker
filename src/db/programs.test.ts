import { db } from './db';
import {
  addExercise,
  createProgram,
  defaultExercise,
  deleteExercise,
  deleteProgram,
  exerciseNamesForClient,
  listExercises,
  listPrograms,
  moveExercise,
  renameProgram,
  updateExercise,
  weightLabelsForClient,
  addSuperset,
  updateSuperset,
  deleteSuperset,
  listProgramItems,
  moveItem,
} from './programs';

beforeEach(async () => {
  await Promise.all([db.clients.clear(), db.programs.clear(), db.exercises.clear(), db.supersets.clear()]);
});

const ex = (name: string, extra: Partial<typeof defaultExercise> = {}) => ({ ...defaultExercise, name, ...extra });

it('creates several programs per client and renames them', async () => {
  const a = await createProgram('client-1', 'Day A');
  await createProgram('client-1', 'Day B');
  await createProgram('client-2', 'Other client');
  await renameProgram(a.id, '  Upper   body ');

  const list = await listPrograms('client-1');
  expect(list.map((p) => p.name)).toEqual(['Upper body', 'Day B']);
  await expect(createProgram('client-1', ' ')).rejects.toThrow('required');
});

it('adds exercises in order and counts them', async () => {
  const p = await createProgram('client-1', 'Day A');
  await addExercise(p.id, ex('Back squat', { weightLb: 135 }));
  await addExercise(p.id, ex('Plank', { type: 'time', seconds: 45 }));
  await addExercise(p.id, ex('Row', { type: 'distance', distance: 500, distanceUnit: 'm' }));

  expect((await listExercises(p.id)).map((e) => e.name)).toEqual(['Back squat', 'Plank', 'Row']);
  expect((await listPrograms('client-1'))[0].exerciseCount).toBe(3);
});

it('keeps exact typed values and cleans bad ones', async () => {
  const p = await createProgram('client-1', 'Day A');
  const e = await addExercise(p.id, ex('Bench press', { weightLb: 142, sets: 0, reps: -3 }));
  expect(e.weightLb).toBe(142);
  expect(e.sets).toBe(1); // at least one set
  expect(e.reps).toBe(0);
});

it('reorders exercises with up and down', async () => {
  const p = await createProgram('client-1', 'Day A');
  const a = await addExercise(p.id, ex('A'));
  await addExercise(p.id, ex('B'));
  const c = await addExercise(p.id, ex('C'));

  await moveExercise(c.id, -1);
  expect((await listExercises(p.id)).map((e) => e.name)).toEqual(['A', 'C', 'B']);
  await moveExercise(a.id, 1);
  expect((await listExercises(p.id)).map((e) => e.name)).toEqual(['C', 'A', 'B']);
  await moveExercise(c.id, -1); // already first: nothing happens
  expect((await listExercises(p.id)).map((e) => e.name)).toEqual(['C', 'A', 'B']);
});

it('edits and deletes exercises', async () => {
  const p = await createProgram('client-1', 'Day A');
  const e = await addExercise(p.id, ex('Push-up', { type: 'bodyweight' }));
  await updateExercise(e.id, ex('Push-up', { type: 'bodyweight', reps: 15 }));
  expect((await listExercises(p.id))[0].reps).toBe(15);
  await deleteExercise(e.id);
  expect(await listExercises(p.id)).toEqual([]);
});

it('deleting a program removes its exercises', async () => {
  const p = await createProgram('client-1', 'Day A');
  await addExercise(p.id, ex('Deadlift'));
  await deleteProgram(p.id);
  expect(await listPrograms('client-1')).toEqual([]);
  expect(await db.exercises.count()).toBe(0);
});

it('suggests exercise names from all of a client’s programs', async () => {
  const a = await createProgram('client-1', 'Day A');
  const b = await createProgram('client-1', 'Day B');
  const other = await createProgram('client-2', 'X');
  await addExercise(a.id, ex('Squat'));
  await addExercise(b.id, ex('Lunge'));
  await addExercise(b.id, ex('Squat'));
  await addExercise(other.id, ex('Not mine'));
  expect(await exerciseNamesForClient('client-1')).toEqual(['Lunge', 'Squat']);
});

it('stores a typed weight such as a band color', async () => {
  const p = await createProgram('client-1', 'Day A');
  const e = await addExercise(p.id, ex('Band pull-apart', { weightMode: 'label', weightLabel: '  Red   band ' }));
  expect(e.weightLabel).toBe('Red band');
  await expect(addExercise(p.id, ex('Monster walk', { weightMode: 'label', weightLabel: ' ' }))).rejects.toThrow('Enter the band');

  // Used labels come first, then common band colors, without duplicates
  await addExercise(p.id, ex('Face pull', { weightMode: 'label', weightLabel: 'Purple mini band' }));
  const labels = await weightLabelsForClient('client-1');
  expect(labels.slice(0, 2).sort()).toEqual(['Purple mini band', 'Red band']);
  expect(labels.filter((l) => l === 'Red band')).toHaveLength(1);
  expect(labels).toContain('Black band');
});

it('saves notes for each exercise', async () => {
  const p = await createProgram('client-1', 'Day A');
  const e = await addExercise(p.id, ex('Leg press', { notes: '  Seat 4, feet high ' }));
  expect(e.notes).toBe('Seat 4, feet high');
  await updateExercise(e.id, ex('Leg press', { notes: 'Seat 5' }));
  expect((await listExercises(p.id))[0].notes).toBe('Seat 5');
});

// Shorthand: the program as text, e.g. ['Squat', '[Push-up, Pull-up]', 'Plank']
async function layout(programId: string) {
  return (await listProgramItems(programId)).map((i) =>
    i.kind === 'exercise' ? i.exercise.name : `[${i.exercises.map((e) => e.name).join(', ')}]`,
  );
}

describe('supersets', () => {
  it('groups exercises in a superset between regular exercises', async () => {
    const p = await createProgram('client-1', 'Day A');
    await addExercise(p.id, ex('Squat'));
    const s = await addSuperset(p.id, { rounds: 3, restSeconds: 90 });
    await addExercise(p.id, ex('Push-up', { groupId: s.id, type: 'bodyweight' }));
    await addExercise(p.id, ex('Goblet squat', { groupId: s.id }));
    await addExercise(p.id, ex('Pull-up', { groupId: s.id, type: 'bodyweight' }));
    await addExercise(p.id, ex('Plank', { type: 'time' }));

    expect(await layout(p.id)).toEqual(['Squat', '[Push-up, Goblet squat, Pull-up]', 'Plank']);
    expect((await listExercises(p.id)).map((e) => e.name)).toEqual(['Squat', 'Push-up', 'Goblet squat', 'Pull-up', 'Plank']);
    expect((await listPrograms('client-1'))[0].exerciseCount).toBe(5);

    await updateSuperset(s.id, { rounds: 4, restSeconds: 0 });
    expect(await db.supersets.get(s.id)).toMatchObject({ rounds: 4, restSeconds: 0 });
  });

  it('moves a whole superset, and exercises within it', async () => {
    const p = await createProgram('client-1', 'Day A');
    await addExercise(p.id, ex('Squat'));
    const s = await addSuperset(p.id);
    const a = await addExercise(p.id, ex('A', { groupId: s.id }));
    await addExercise(p.id, ex('B', { groupId: s.id }));

    await moveItem(p.id, s.id, -1);
    expect(await layout(p.id)).toEqual(['[A, B]', 'Squat']);
    await moveExercise(a.id, 1);
    expect(await layout(p.id)).toEqual(['[B, A]', 'Squat']);
  });

  it('moves an exercise into and out of a superset', async () => {
    const p = await createProgram('client-1', 'Day A');
    const s = await addSuperset(p.id);
    const sq = await addExercise(p.id, ex('Squat'));
    await addExercise(p.id, ex('Lunge'));

    await updateExercise(sq.id, ex('Squat', { groupId: s.id }));
    expect(await layout(p.id)).toEqual(['[Squat]', 'Lunge']);
    await updateExercise(sq.id, ex('Squat', { groupId: null }));
    expect(await layout(p.id)).toEqual(['[]', 'Lunge', 'Squat']);
  });

  it('deletes a superset, keeping or deleting its exercises', async () => {
    const p = await createProgram('client-1', 'Day A');
    await addExercise(p.id, ex('First'));
    const s1 = await addSuperset(p.id);
    await addExercise(p.id, ex('A', { groupId: s1.id }));
    await addExercise(p.id, ex('B', { groupId: s1.id }));
    await addExercise(p.id, ex('Last'));

    await deleteSuperset(s1.id, true);
    expect(await layout(p.id)).toEqual(['First', 'A', 'B', 'Last']);

    const s2 = await addSuperset(p.id);
    await addExercise(p.id, ex('C', { groupId: s2.id }));
    await deleteSuperset(s2.id, false);
    expect(await layout(p.id)).toEqual(['First', 'A', 'B', 'Last']);
    expect(await db.supersets.count()).toBe(0);
  });

  it('can add a superset in place of an exercise', async () => {
    const p = await createProgram('client-1', 'Day A');
    await addExercise(p.id, ex('First'));
    const mid = await addExercise(p.id, ex('Middle'));
    await addExercise(p.id, ex('Last'));
    const s = await addSuperset(p.id, undefined, mid.id);
    await updateExercise(mid.id, ex('Middle', { groupId: s.id }));
    expect(await layout(p.id)).toEqual(['First', '[Middle]', 'Last']);
  });

  it('deleting a program removes its supersets', async () => {
    const p = await createProgram('client-1', 'Day A');
    const s = await addSuperset(p.id);
    await addExercise(p.id, ex('A', { groupId: s.id }));
    await deleteProgram(p.id);
    expect(await db.supersets.count()).toBe(0);
    expect(await db.exercises.count()).toBe(0);
  });
});

it('stores an optional default rest time', async () => {
  const p = await createProgram('client-1', 'Day A');
  const none = await addExercise(p.id, ex('Squat'));
  const rest = await addExercise(p.id, ex('Bench', { restSeconds: 90 }));
  expect(none.restSeconds).toBe(0);
  expect(rest.restSeconds).toBe(90);
});
