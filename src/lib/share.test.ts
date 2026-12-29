import { db } from '../db/db';
import { addClient } from '../db/clients';
import { addExercise, addSuperset, createProgram, defaultExercise, listProgramItems, listPrograms } from '../db/programs';
import { finishSession, setEntryNotes, startSession, updateSet } from '../db/sessions';
import { updateExercise } from '../db/programs';
import { collectPrograms, importPrograms, makeShareFile, programsAsText, readShareFile, shareFileName } from './share';

beforeEach(() => Promise.all(['clients', 'programs', 'exercises', 'supersets', 'sessions'].map((t) => db.table(t).clear())));

async function sampleProgram() {
  const c = await addClient({ name: 'Alex Sample' });
  const p = await createProgram(c.id, 'Day A');
  await addExercise(p.id, { ...defaultExercise, name: 'Goblet squat', sets: 3, reps: 10, weightLb: 35, restSeconds: 90, notes: 'Heels on plates' });
  const s = await addSuperset(p.id, { rounds: 3, restSeconds: 60 });
  await addExercise(p.id, { ...defaultExercise, name: 'Push-up', type: 'bodyweight', reps: 10, groupId: s.id });
  await addExercise(p.id, { ...defaultExercise, name: 'Row', weightMode: 'label', weightLabel: 'Red band', reps: 12, groupId: s.id, notes: 'Seat 6' });
  await addExercise(p.id, { ...defaultExercise, name: 'Plank', type: 'time', seconds: 45, sets: 2 });
  await addExercise(p.id, { ...defaultExercise, name: 'Row machine', type: 'distance', distance: 500, distanceUnit: 'm', sets: 1 });
  await addSuperset(p.id); // empty superset: left out
  return { c, p };
}

it('writes a readable text for the client, notes only when asked', async () => {
  const { p } = await sampleProgram();
  const shared = await collectPrograms([p.id]);
  expect(programsAsText(shared)).toBe(
    [
      'Day A',
      '1. Goblet squat: 3 × 10 @ 35 lb · rest 1:30',
      '2. Superset, 3 rounds · rest 1:00 after each round',
      '   a. Push-up: 10 reps',
      '   b. Row: 12 @ Red band',
      '3. Plank: 2 × 0:45',
      '4. Row machine: 1 × 500 m',
    ].join('\n'),
  );
  const withNotes = programsAsText(shared, { notes: true });
  expect(withNotes).toContain('1. Goblet squat: 3 × 10 @ 35 lb · rest 1:30\n   Heels on plates');
  expect(withNotes).toContain('   b. Row: 12 @ Red band\n      Seat 6');
});

it('round trip: a shared file imports as an exact copy for another client', async () => {
  const { c, p } = await sampleProgram();
  const b = await createProgram(c.id, 'Day B');
  await addExercise(b.id, { ...defaultExercise, name: 'Deadlift', weightLb: 95 });
  const text = makeShareFile(await collectPrograms([p.id, b.id]));
  expect(text).not.toContain('Alex Sample'); // no client name in the file
  expect(text).not.toContain(c.id);

  const other = await addClient({ name: 'Blair Sample' });
  await createProgram(other.id, 'Day A'); // already has a Day A
  await importPrograms(other.id, readShareFile(text).programs);
  const programs = await listPrograms(other.id);
  expect(programs.map((x) => x.name)).toEqual(['Day A', 'Day A (2)', 'Day B']);

  const strip = (items: Awaited<ReturnType<typeof listProgramItems>>) =>
    items.map((it) =>
      it.kind === 'exercise'
        ? { ...it.exercise, id: 0, programId: 0, createdAt: 0, updatedAt: 0 }
        : { rounds: it.superset.rounds, rest: it.superset.restSeconds, ex: it.exercises.map((e) => ({ ...e, id: 0, programId: 0, groupId: 0, createdAt: 0, updatedAt: 0 })) },
    );
  const original = strip(await listProgramItems(p.id)).filter((x) => !('ex' in x) || (x.ex as unknown[]).length);
  expect(strip(await listProgramItems(programs[1].id))).toEqual(original);
});

it('refuses files that are not program files, or from a newer app', () => {
  expect(() => readShareFile('not json')).toThrow(/isn’t a programs file/);
  expect(() => readShareFile('{"format":"workout-tracker-backup","version":1}')).toThrow(/full backup/);
  expect(() => readShareFile('{"format":"workout-tracker-programs","version":99,"programs":[]}')).toThrow(/newer version/);
  expect(() => readShareFile('{"format":"workout-tracker-programs","version":1,"programs":[]}')).toThrow(/no programs/);
  // Odd values are cleaned up rather than trusted
  const f = readShareFile(JSON.stringify({ format: 'workout-tracker-programs', version: 1, programs: [{ name: ' Day C ', items: [{ kind: 'exercise', exercise: { name: 'Squat', type: 'nope', sets: -2, reps: 'x' } }] }] }));
  expect(f.programs[0]).toMatchObject({ name: 'Day C', items: [{ exercise: { name: 'Squat', type: 'weight', sets: 1, reps: 0 } }] });
});

it('names the file after the programs', () => {
  expect(shareFileName(['Day A', 'Day B'])).toBe('Day A + Day B.workout.json');
  expect(shareFileName(['A/B'])).toBe('A-B.workout.json');
  expect(shareFileName(['1', '2', '3', '4'])).toBe('4 programs.workout.json');
});

it('shares the weights, reps and notes of the most recent session', async () => {
  const { c, p } = await sampleProgram();
  const older = await startSession(c.id, p.id);
  await updateSet(older.id, 0, 0, { weightLb: 40 });
  await finishSession(older.id);
  await db.sessions.update(older.id, { startedAt: older.startedAt - 1000 });

  const s = await startSession(c.id, p.id);
  // Goblet squat: 45×8, 50×6, 50×6. Superset push-ups: 12 every round. Row: Blue band.
  await updateSet(s.id, 0, 0, { weightLb: 45, reps: 8 });
  await updateSet(s.id, 0, 1, { weightLb: 50, reps: 6 });
  await updateSet(s.id, 0, 2, { weightLb: 50, reps: 6 });
  for (const r of [0, 1, 2]) {
    await updateSet(s.id, 1, r, { reps: 12 });
    await updateSet(s.id, 2, r, { weightLabel: 'Blue band' });
  }
  await setEntryNotes(s.id, 0, 'Heels flat');
  await finishSession(s.id);
  await setEntryNotes(s.id, 2, 'Seat 7'); // corrected after finishing: still the most recent

  const shared = await collectPrograms([p.id]);
  expect(programsAsText(shared, { notes: true })).toBe(
    [
      'Day A',
      '1. Goblet squat: 8 @ 45 lb, 6 @ 50 lb, 6 @ 50 lb · rest 1:30',
      '   Heels flat',
      '2. Superset, 3 rounds · rest 1:00 after each round',
      '   a. Push-up: 12 reps',
      '   b. Row: 12 @ Blue band',
      '      Seat 7',
      '3. Plank: 2 × 0:45',
      '4. Row machine: 1 × 500 m',
    ].join('\n'),
  );

  // The other trainer's first session starts with the same sets
  const other = await addClient({ name: 'Blair Sample' });
  const [copy] = await importPrograms(other.id, readShareFile(makeShareFile(shared)).programs);
  const first = await startSession(other.id, copy.id);
  expect(first.entries[0].sets.map((x) => [x.weightLb, x.reps, x.done])).toEqual([
    [45, 8, false],
    [50, 6, false],
    [50, 6, false],
  ]);
  expect(first.entries.map((e) => e.notes)).toEqual(['Heels flat', '', 'Seat 7', '', '']);
  // Sharing it on before anyone trains keeps the sets too
  await db.sessions.delete(first.id);
  expect(await collectPrograms([copy.id])).toEqual(shared);

  // Typing a new target on the program page replaces the set-by-set values
  const ex = (await db.exercises.where('programId').equals(copy.id).toArray()).find((e) => e.name === 'Goblet squat')!;
  await updateExercise(ex.id, { ...ex, notes: 'New note' });
  expect((await db.exercises.get(ex.id))?.setTargets).toHaveLength(3);
  await updateExercise(ex.id, { ...ex, weightLb: 60 });
  expect((await db.exercises.get(ex.id))?.setTargets).toBeUndefined();
  expect((await startSession(other.id, copy.id)).entries[0].sets.map((x) => x.weightLb)).toEqual([60, 60, 60]);
});
