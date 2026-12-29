import { db } from './db';
import { addClient, clientDataCounts, deleteClient, setArchived } from './clients';
import { addExercise, addSuperset, createProgram, defaultExercise } from './programs';
import { finishSession, setSessionTodoText, startSession } from './sessions';
import { addPhoto } from './photos';
import { addHomework } from './homework';
import { addTodo } from './todos';
import { createGroup } from './groups';
import { addGroupToDay, addToDay, dateKey } from './today';
import { startGroupSession } from './groupSessions';

beforeEach(() => Promise.all(db.tables.map((t) => t.clear())));

const fakePhoto = { blob: new Blob(['x']), thumb: new Blob(['t']), width: 1600, height: 1200, date: '2026-12-01', note: '' };

async function person(name: string) {
  const c = await addClient({ name });
  const p = await createProgram(c.id, 'Day A');
  await addExercise(p.id, { ...defaultExercise, name: 'Squat' });
  const s = await addSuperset(p.id);
  await addExercise(p.id, { ...defaultExercise, name: 'Push-up', groupId: s.id });
  return { c, p };
}

it('only deletes archived clients', async () => {
  const { c } = await person('Alex Sample');
  await expect(deleteClient(c.id)).rejects.toThrow(/Archive the client/);
  expect(await db.clients.count()).toBe(1);
});

it('deletes the client and everything of theirs, and nobody else’s', async () => {
  const alex = await person('Alex Sample');
  const blair = await person('Blair Sample');
  const casey = await person('Casey Sample');

  // Alex: a session with a to-do, a typed to-do, a photo
  const s = await startSession(alex.c.id, alex.p.id);
  await setSessionTodoText(s.id, 'Check Alex knee');
  await finishSession(s.id);
  await addTodo('Call Alex', alex.c.id);
  await addTodo('Order bands'); // no client: kept
  await addPhoto(alex.c.id, fakePhoto);
  await addPhoto(blair.c.id, fakePhoto);
  for (const id of [alex.c.id, blair.c.id])
    await addHomework(id, { kind: 'food', title: 'Track food', details: '', startDate: '2026-12-01', endDate: null, weekdays: [1] });
  // A group session with Alex and Blair
  await startGroupSession('Pair', [
    { clientId: alex.c.id, programId: alex.p.id },
    { clientId: blair.c.id, programId: blair.p.id },
  ]);
  // Saved groups and day lists
  const pair = await createGroup({ name: 'Pair', clientIds: [alex.c.id, blair.c.id] });
  const trio = await createGroup({ name: 'Trio', clientIds: [alex.c.id, blair.c.id, casey.c.id] });
  await addToDay(dateKey(), alex.c.id);
  await addGroupToDay(dateKey(), trio.id);

  await setArchived(alex.c.id, true);
  expect(await clientDataCounts(alex.c.id)).toEqual({ programs: 1, sessions: 2, photos: 1, todos: 2, homework: 1 });
  await deleteClient(alex.c.id);

  expect(await db.clients.get(alex.c.id)).toBeUndefined();
  expect(await clientDataCounts(alex.c.id)).toEqual({ programs: 0, sessions: 0, photos: 0, todos: 0, homework: 0 });
  const programIds = (await db.programs.toArray()).map((p) => p.id);
  expect((await db.exercises.toArray()).every((e) => programIds.includes(e.programId))).toBe(true);
  expect((await db.supersets.toArray()).every((x) => programIds.includes(x.programId))).toBe(true);
  expect((await db.todos.toArray()).map((t) => t.text)).toEqual(['Order bands']);

  // Everyone else is untouched
  expect(await db.clients.count()).toBe(2);
  expect(await clientDataCounts(blair.c.id)).toEqual({ programs: 1, sessions: 1, photos: 1, todos: 0, homework: 1 });
  expect(await db.exercises.count()).toBe(4);
  // Groups: Pair would have one person left, so it's gone; Trio keeps two
  expect(await db.groups.get(pair.id)).toBeUndefined();
  expect((await db.groups.get(trio.id))?.clientIds).toEqual([blair.c.id, casey.c.id]);
  // Day list: Alex's own row is gone, the group row lost Alex
  const rows = await db.dayClients.toArray();
  expect(rows.map((r) => r.clientIds)).toEqual([[blair.c.id, casey.c.id]]);
});
