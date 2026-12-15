import Dexie from 'dexie';
import { WorkoutDB } from './db';

it('upgrades exercises saved before typed weights and notes existed', async () => {
  const name = 'upgrade-test';
  // Recreate the database exactly as version 2 left it on the iPad.
  const old = new Dexie(name);
  old.version(1).stores({ clients: 'id, name, archived' });
  old.version(2).stores({ programs: 'id, clientId', exercises: 'id, programId' });
  await old.table('exercises').add({ id: 'e1', programId: 'p1', name: 'Squat', type: 'weight', weightLb: 135 });
  old.close();

  const db = new WorkoutDB(name);
  const ex = await db.exercises.get('e1');
  expect(ex).toMatchObject({ name: 'Squat', weightLb: 135, weightMode: 'lb', weightLabel: '', notes: '', groupId: null, restSeconds: 0 });
  db.close();
  await Dexie.delete(name);
});

it('upgrades Today rows saved before groups existed', async () => {
  const name = 'upgrade-test-day';
  const old = new Dexie(name);
  old.version(1).stores({ clients: 'id, name, archived' });
  old.version(8).stores({ dayClients: 'id, date, clientId' });
  await old.table('dayClients').add({ id: 'd1', date: '2026-12-14', clientId: 'c1', position: 0, start: '09:00', end: '10:00', createdAt: 1 });
  old.close();

  const db = new WorkoutDB(name);
  const row = await db.dayClients.get('d1');
  expect(row).toMatchObject({ clientIds: ['c1'], name: '', groupId: null, start: '09:00' });
  expect(row).not.toHaveProperty('clientId');
  db.close();
  await Dexie.delete(name);
});

it('upgrades sessions saved before group sessions existed', async () => {
  const name = 'upgrade-test-sessions';
  const old = new Dexie(name);
  old.version(1).stores({ clients: 'id, name, archived' });
  old.version(10).stores({ sessions: 'id, clientId, programId, startedAt' });
  await old.table('sessions').add({ id: 's1', clientId: 'c1', programId: 'p1', programName: 'Day A', startedAt: 1, finishedAt: 2, entries: [], supersets: [] });
  old.close();

  const db = new WorkoutDB(name);
  expect(await db.sessions.get('s1')).toMatchObject({ groupSessionId: null, groupName: '', groupPosition: 0, programName: 'Day A' });
  db.close();
  await Dexie.delete(name);
});
