import { strToU8, zipSync } from 'fflate';
import { db, type Photo } from '../db/db';
import { addClient } from '../db/clients';
import { addExercise, createProgram, defaultExercise } from '../db/programs';
import { finishSession, setSessionTodoText, startSession } from '../db/sessions';
import { addToDay } from '../db/today';
import { backupFileName, collectData, makeBackupZip, readBackupZip, restoreData, type BackupData } from './backup';

const TABLES = ['clients', 'programs', 'exercises', 'supersets', 'sessions', 'todos', 'dayClients', 'groups', 'homework', 'photos'] as const;
beforeEach(() => Promise.all(TABLES.map((t) => db.table(t).clear())));

// Placeholder bytes stand in for photos: no real images in tests.
const placeholderPhoto = (clientId: string): Photo => ({
  id: 'ph1',
  clientId,
  date: '2026-12-01',
  note: 'Front',
  blob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/jpeg' }),
  thumb: new Blob([new Uint8Array([9, 9])], { type: 'image/jpeg' }),
  width: 1600,
  height: 1200,
  createdAt: 1,
});

async function sampleData(): Promise<BackupData> {
  const c = await addClient({ name: 'Taylor Example', notes: 'Made-up client' });
  const p = await createProgram(c.id, 'Day A');
  await addExercise(p.id, { ...defaultExercise, name: 'Goblet squat' });
  const s = await startSession(c.id, p.id);
  await setSessionTodoText(s.id, 'Order a heavier kettlebell');
  await finishSession(s.id);
  await addToDay('2026-12-14', c.id);
  const { createGroup } = await import('../db/groups');
  const other = await addClient({ name: 'Morgan Example' });
  await createGroup({ name: 'Pair', clientIds: [c.id, other.id] });
  const { addHomework } = await import('../db/homework');
  await addHomework(c.id, { kind: 'cardio', title: 'Walk 20 min', details: '', startDate: '2026-12-14', endDate: null, weekdays: [1, 3] });
  const data = await collectData();
  // The test database can't hold real Blobs, so add the photo here instead.
  return { ...data, photos: [placeholderPhoto(c.id)] };
}

it('round-trips everything, photos included, through the .zip', async () => {
  const data = await sampleData();
  const bytes = await makeBackupZip(data, 1234);
  const { data: back, exportedAt } = await readBackupZip(bytes);
  expect(exportedAt).toBe(1234);
  for (const t of TABLES.filter((t) => t !== 'photos')) expect(back[t]).toEqual(data[t]);
  expect(back.photos).toHaveLength(1);
  const { blob, thumb, ...meta } = back.photos[0];
  expect(meta).toEqual({ id: 'ph1', clientId: data.photos[0].clientId, date: '2026-12-01', note: 'Front', width: 1600, height: 1200, createdAt: 1 });
  expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([1, 2, 3, 4]);
  expect([...new Uint8Array(await thumb.arrayBuffer())]).toEqual([9, 9]);
});

it('restoring replaces what is on the device', async () => {
  const data = await sampleData();
  const bytes = await makeBackupZip({ ...data, photos: [] });
  await addClient({ name: 'Added after backup' });
  const { data: back } = await readBackupZip(bytes);
  await restoreData(back);
  expect((await db.clients.toArray()).map((c) => c.name).sort()).toEqual(['Morgan Example', 'Taylor Example']);
  expect((await db.groups.toArray()).map((g) => g.name)).toEqual(['Pair']);
  expect(await db.sessions.count()).toBe(1);
  expect((await db.todos.toArray()).map((t) => t.text)).toEqual(['Order a heavier kettlebell']);
  expect(await db.dayClients.count()).toBe(1);
});

it('refuses files that are not backups, with a clear message', async () => {
  await expect(readBackupZip(new Uint8Array([1, 2, 3]))).rejects.toThrow(/couldn’t be opened/);
  await expect(readBackupZip(zipSync({ 'notes.txt': strToU8('hi') }))).rejects.toThrow(/no data.json/);
  const newer = zipSync({ 'data.json': strToU8(JSON.stringify({ format: 'workout-tracker-backup', version: 99, dbVersion: 1, tables: {} })) });
  await expect(readBackupZip(newer)).rejects.toThrow(/newer version/);
});

it('names the file by date', () => {
  expect(backupFileName(new Date(2026, 11, 4).getTime())).toBe('workout-backup-2026-12-04.zip');
});

it('reads Today rows from backups made before groups', async () => {
  const old = {
    format: 'workout-tracker-backup',
    version: 1,
    dbVersion: 9,
    exportedAt: 1,
    tables: { dayClients: [{ id: 'd1', date: '2026-12-14', clientId: 'c1', position: 0, start: '', end: '', createdAt: 1 }], photos: [] },
  };
  const { data } = await readBackupZip(zipSync({ 'data.json': strToU8(JSON.stringify(old)) }));
  expect(data.dayClients).toEqual([{ id: 'd1', date: '2026-12-14', clientIds: ['c1'], name: '', groupId: null, position: 0, start: '', end: '', createdAt: 1 }]);
  expect(data.groups).toEqual([]);
});
