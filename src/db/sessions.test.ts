import { db } from './db';
import { addExercise, addSuperset, createProgram, defaultExercise, listExercises, updateExercise } from './programs';
import {
  activeSession,
  addExerciseToSession,
  addRound,
  addSet,
  finishSession,
  listSessions,
  progress,
  removeRound,
  removeSet,
  startSession,
  updateSet,
  setSessionTodoText,
  todoLines,
  addSupersetToSession,
  addExerciseToSessionSuperset,
  updateSessionSuperset,
  removeSupersetFromSession,
  roundsOf,
  setEntryNotes,
  setSessionNotes,
  hasNoteAlert,
  keepNoteAlert,
  removeNoteAlert,
  reopenSession,
  getSession,
} from './sessions';
import { listProgramItems } from './programs';
import { countOpenTodos, listOpenTodos, setTodoDone } from './todos';

beforeEach(async () => {
  await Promise.all([db.programs.clear(), db.exercises.clear(), db.supersets.clear(), db.sessions.clear(), db.todos.clear()]);
});

const ex = (name: string, extra: Partial<typeof defaultExercise> = {}) => ({ ...defaultExercise, name, ...extra });

it('first session is filled from the program targets', async () => {
  const p = await createProgram('c1', 'Day A');
  await addExercise(p.id, ex('Squat', { sets: 3, reps: 8, weightLb: 135, restSeconds: 90 }));
  await addExercise(p.id, ex('Plank', { type: 'time', sets: 2, seconds: 45 }));

  const s = await startSession('c1', p.id);
  expect(s.programName).toBe('Day A');
  expect(s.entries.map((e) => [e.name, e.sets.length])).toEqual([
    ['Squat', 3],
    ['Plank', 2],
  ]);
  expect(s.entries[0].sets[0]).toEqual({ reps: 8, weightLb: 135, weightLabel: '', seconds: 30, distance: 1, done: false });
  expect(s.entries[0].restSeconds).toBe(90);
  expect(s.entries[1].sets[1].seconds).toBe(45);
});

it('next session is filled from the last one, set by set, all un-ticked', async () => {
  const p = await createProgram('c1', 'Day A');
  await addExercise(p.id, ex('Squat', { sets: 3, reps: 8, weightLb: 135 }));
  const first = await startSession('c1', p.id);
  await updateSet(first.id, 0, 0, { weightLb: 142, done: true });
  await updateSet(first.id, 0, 1, { weightLb: 147, reps: 6, done: true });
  await finishSession(first.id);

  const second = await startSession('c1', p.id);
  const sets = second.entries[0].sets;
  expect(sets.map((s) => [s.weightLb, s.reps, s.done])).toEqual([
    [142, 8, false],
    [147, 6, false],
    [135, 8, false],
  ]);
});

it('a program change in set count is respected; extra sets copy the last one', async () => {
  const p = await createProgram('c1', 'Day A');
  const sq = await addExercise(p.id, ex('Squat', { sets: 1, weightLb: 100 }));
  const first = await startSession('c1', p.id);
  await updateSet(first.id, 0, 0, { weightLb: 110 });
  await updateExercise(sq.id, ex('Squat', { sets: 3, weightLb: 100 }));
  const second = await startSession('c1', p.id);
  expect(second.entries[0].sets.map((s) => s.weightLb)).toEqual([110, 110, 110]);
});

it('only uses sessions of the same client and program', async () => {
  const p = await createProgram('c1', 'Day A');
  await addExercise(p.id, ex('Squat', { weightLb: 100 }));
  const other = await startSession('c2', p.id);
  await updateSet(other.id, 0, 0, { weightLb: 300 });
  const mine = await startSession('c1', p.id);
  expect(mine.entries[0].sets[0].weightLb).toBe(100);
});

it('supersets become rounds with their rest', async () => {
  const p = await createProgram('c1', 'Circuit');
  const s = await addSuperset(p.id, { rounds: 3, restSeconds: 60 });
  await addExercise(p.id, ex('Push-up', { type: 'bodyweight', groupId: s.id }));
  await addExercise(p.id, ex('Squat', { type: 'bodyweight', groupId: s.id }));
  await addExercise(p.id, ex('Row', { sets: 2 }));

  const session = await startSession('c1', p.id);
  expect(session.entries.map((e) => [e.name, e.groupId === s.id, e.sets.length])).toEqual([
    ['Push-up', true, 3],
    ['Squat', true, 3],
    ['Row', false, 2],
  ]);
  expect(session.supersets).toEqual([{ id: s.id, restSeconds: 60 }]);

  await addRound(session.id, s.id);
  let saved = await db.sessions.get(session.id);
  expect(saved!.entries.slice(0, 2).map((e) => e.sets.length)).toEqual([4, 4]);
  await removeRound(session.id, s.id);
  saved = await db.sessions.get(session.id);
  expect(saved!.entries.slice(0, 2).map((e) => e.sets.length)).toEqual([3, 3]);
});

it('adds and removes sets, keeping at least one', async () => {
  const p = await createProgram('c1', 'Day A');
  await addExercise(p.id, ex('Squat', { sets: 1, weightLb: 95 }));
  const s = await startSession('c1', p.id);
  await updateSet(s.id, 0, 0, { done: true });
  await addSet(s.id, 0);
  let saved = await db.sessions.get(s.id);
  expect(saved!.entries[0].sets).toHaveLength(2);
  expect(saved!.entries[0].sets[1]).toMatchObject({ weightLb: 95, done: false });
  await removeSet(s.id, 0);
  await removeSet(s.id, 0);
  saved = await db.sessions.get(s.id);
  expect(saved!.entries[0].sets).toHaveLength(1);
  expect(progress(saved!)).toEqual({ done: 1, total: 1 });
});

it('an exercise added during a session is also added to the program', async () => {
  const p = await createProgram('c1', 'Day A');
  await addExercise(p.id, ex('Squat'));
  const s = await startSession('c1', p.id);
  await addExerciseToSession(s.id, ex('Calf raise', { sets: 2, reps: 15 }));

  const saved = await db.sessions.get(s.id);
  expect(saved!.entries.map((e) => e.name)).toEqual(['Squat', 'Calf raise']);
  expect(saved!.entries[1].sets).toHaveLength(2);
  expect((await listExercises(p.id)).map((e) => e.name)).toEqual(['Squat', 'Calf raise']);
});

it('tracks the session in progress and lists newest first', async () => {
  const p = await createProgram('c1', 'Day A');
  const a = await startSession('c1', p.id);
  expect((await activeSession('c1'))?.id).toBe(a.id);
  await finishSession(a.id);
  expect(await activeSession('c1')).toBeUndefined();
  const b = await startSession('c1', p.id);
  expect((await listSessions('c1')).map((s) => s.id)).toEqual([b.id, a.id]);
});

it('a logged session is not changed by later program edits', async () => {
  const p = await createProgram('c1', 'Day A');
  const sq = await addExercise(p.id, ex('Squat'));
  const s = await startSession('c1', p.id);
  await updateExercise(sq.id, ex('Front squat'));
  expect((await db.sessions.get(s.id))!.entries[0].name).toBe('Squat');
});

it('splits the to-do box into one item per line', () => {
  expect(todoLines('Order red band\n\n - Call about knee \n• Buy chalk')).toEqual(['Order red band', 'Call about knee', 'Buy chalk']);
});

it('finishing a session adds its to-dos once', async () => {
  const p = await createProgram('c1', 'Day A');
  const s = await startSession('c1', p.id);
  await setSessionTodoText(s.id, 'Order red band\nEmail new program');
  expect(await countOpenTodos()).toBe(0); // nothing until finished

  await finishSession(s.id);
  const todos = await listOpenTodos();
  expect(todos.map((t) => t.text)).toEqual(['Order red band', 'Email new program']);
  expect(todos[0]).toMatchObject({ clientId: 'c1', sessionId: s.id, done: 0 });
  expect(todos[0].createdAt).toBeGreaterThan(0);

  await finishSession(s.id); // finishing again adds nothing
  expect(await countOpenTodos()).toBe(2);

  await setTodoDone(todos[0].id, true);
  expect(await countOpenTodos()).toBe(1);
});

describe('supersets added during a session', () => {
  it('creates the superset in the session and the program, then adds exercises', async () => {
    const p = await createProgram('c1', 'Day A');
    await addExercise(p.id, ex('Squat'));
    const s = await startSession('c1', p.id);

    const groupId = await addSupersetToSession(s.id, { rounds: 4, restSeconds: 45 });
    let saved = (await db.sessions.get(s.id))!;
    expect(saved.supersets).toEqual([{ id: groupId, restSeconds: 45, rounds: 4 }]);
    expect(roundsOf(saved, groupId)).toBe(4);

    await addExerciseToSessionSuperset(s.id, groupId, ex('Push-up', { type: 'bodyweight' }));
    await addExerciseToSessionSuperset(s.id, groupId, ex('Lunge', { type: 'bodyweight' }));
    saved = (await db.sessions.get(s.id))!;
    expect(saved.entries.map((e) => [e.name, e.groupId === groupId, e.sets.length, e.restSeconds])).toEqual([
      ['Squat', false, 3, 0],
      ['Push-up', true, 4, 45],
      ['Lunge', true, 4, 45],
    ]);

    // The program has it too, so next time it's there
    const items = await listProgramItems(p.id);
    expect(items.map((i) => (i.kind === 'superset' ? `[${i.exercises.map((e) => e.name).join(', ')}]` : i.exercise.name))).toEqual([
      'Squat',
      '[Push-up, Lunge]',
    ]);
  });

  it('changes rounds and rest, and can be removed from the session only', async () => {
    const p = await createProgram('c1', 'Day A');
    const s = await startSession('c1', p.id);
    const groupId = await addSupersetToSession(s.id, { rounds: 3, restSeconds: 60 });
    await addExerciseToSessionSuperset(s.id, groupId, ex('Row'));

    await updateSessionSuperset(s.id, groupId, { rounds: 5, restSeconds: 90 });
    let saved = (await db.sessions.get(s.id))!;
    expect(saved.entries[0].sets).toHaveLength(5);
    expect(saved.supersets[0].restSeconds).toBe(90);
    await updateSessionSuperset(s.id, groupId, { rounds: 2, restSeconds: 90 });
    saved = (await db.sessions.get(s.id))!;
    expect(saved.entries[0].sets).toHaveLength(2);

    await removeSupersetFromSession(s.id, groupId);
    saved = (await db.sessions.get(s.id))!;
    expect(saved.entries).toEqual([]);
    expect(saved.supersets).toEqual([]);
    expect(await db.supersets.count()).toBe(1); // still in the program
  });
});

it('adds a to-do typed on the To Do tab', async () => {
  const { addTodo } = await import('./todos');
  await expect(addTodo('   ')).rejects.toThrow();
  const t = await addTodo('  Call the gym about the cable machine ');
  expect(t).toMatchObject({ text: 'Call the gym about the cable machine', clientId: null, sessionId: null, done: 0 });
});

it('exercise notes edited in a session are kept in the program for next time', async () => {
  const p = await createProgram('c1', 'Day A');
  await addExercise(p.id, ex('Leg press', { notes: 'Seat 4' }));
  await addExercise(p.id, ex('Row', { notes: 'Seat 2' }));
  const first = await startSession('c1', p.id);
  await setEntryNotes(first.id, 0, ' Seat 6 ');
  await finishSession(first.id);
  expect((await listExercises(p.id)).map((e) => e.notes)).toEqual(['Seat 6', 'Seat 2']);

  const second = await startSession('c1', p.id);
  expect(second.entries.map((e) => e.notes)).toEqual(['Seat 6', 'Seat 2']);

  // Correcting a finished session leaves the program (and the new session) alone
  await setEntryNotes(first.id, 0, 'Seat 5');
  expect((await db.sessions.get(first.id))?.entries[0].notes).toBe('Seat 5');
  expect((await listExercises(p.id))[0].notes).toBe('Seat 6');
  expect((await db.sessions.get(second.id))?.entries[0].notes).toBe('Seat 6');
});

describe('note alerts', () => {
  async function finished(notes: string) {
    const now = Date.now();
    await db.clients.put({ id: 'alert-client', name: 'Alex Sample', notes: 'Bad knee', archived: 0, createdAt: now, updatedAt: now });
    const p = await createProgram('alert-client', 'Day A');
    const s = await startSession('alert-client', p.id);
    if (notes) await setSessionNotes(s.id, notes);
    expect(hasNoteAlert((await getSession(s.id))!)).toBe(false); // not while it's in progress
    await finishSession(s.id);
    return s.id;
  }
  const alerting = async (id: string) => hasNoteAlert((await getSession(id))!);
  const clientNotes = async () => (await db.clients.get('alert-client'))!.notes;

  it('alerts after finishing with notes, until deleted; the notes stay on the session', async () => {
    const id = await finished('Sore shoulder');
    expect(await alerting(id)).toBe(true);
    await removeNoteAlert(id);
    expect(await alerting(id)).toBe(false);
    expect((await getSession(id))!.notes).toBe('Sore shoulder');
    expect(await clientNotes()).toBe('Bad knee');
    // Reopened and finished again: only a changed note alerts again
    await reopenSession(id);
    await finishSession(id);
    expect(await alerting(id)).toBe(false);
    await reopenSession(id);
    await setSessionNotes(id, 'Shoulder is fine now');
    await finishSession(id);
    expect(await alerting(id)).toBe(true);
  });

  it('keeping it adds it to the client notes once', async () => {
    const id = await finished(' Sore shoulder ');
    await Promise.all([keepNoteAlert(id), keepNoteAlert(id)]);
    expect(await clientNotes()).toBe('Bad knee\nSore shoulder');
    expect(await alerting(id)).toBe(false);
  });

  it('no notes, no alert; notes written after finishing do alert, older sessions do not', async () => {
    const id = await finished('');
    expect(await alerting(id)).toBe(false);
    await setSessionNotes(id, 'Forgot: sore');
    await setSessionNotes(id, 'Forgot: sore shoulder');
    expect(await alerting(id)).toBe(true);
    const old = await finished('From before this feature');
    await db.sessions.where('id').equals(old).modify((s) => void delete s.noteAlert);
    await setSessionNotes(old, 'From before this feature, edited');
    expect(await alerting(old)).toBe(false);
  });
});
