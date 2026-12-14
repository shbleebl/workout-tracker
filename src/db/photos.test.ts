import { db } from './db';
import { addPhoto, countPhotos, deletePhoto, listPhotos, updatePhoto } from './photos';

beforeEach(() => db.photos.clear());

// Placeholder bytes stand in for images: no real photos in tests.
const fake = (date: string, note = '') => ({
  blob: new Blob(['full'], { type: 'image/jpeg' }),
  thumb: new Blob(['thumb'], { type: 'image/jpeg' }),
  width: 1600,
  height: 1200,
  date,
  note,
});

it('lists a client’s photos newest date first', async () => {
  await addPhoto('c1', fake('2026-10-01', 'Start'));
  await addPhoto('c1', fake('2026-12-01', '  Two months  '));
  await addPhoto('c2', fake('2026-11-01'));
  const list = await listPhotos('c1');
  expect(list.map((p) => [p.date, p.note])).toEqual([
    ['2026-12-01', 'Two months'],
    ['2026-10-01', 'Start'],
  ]);
  expect(await countPhotos('c2')).toBe(1);
});

it('edits the date and note, and deletes', async () => {
  const p = await addPhoto('c1', fake('2026-12-01'));
  await updatePhoto(p.id, { date: '2026-11-30', note: 'Side' });
  expect(await db.photos.get(p.id)).toMatchObject({ date: '2026-11-30', note: 'Side' });
  await deletePhoto(p.id);
  expect(await countPhotos('c1')).toBe(0);
});
