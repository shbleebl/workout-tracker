import { db, type Photo } from './db';

export interface NewPhoto {
  blob: Blob;
  thumb: Blob;
  width: number;
  height: number;
  date: string;
  note: string;
}

export async function addPhoto(clientId: string, input: NewPhoto): Promise<Photo> {
  const photo: Photo = { id: crypto.randomUUID(), clientId, ...input, note: input.note.trim(), createdAt: Date.now() };
  await db.photos.add(photo);
  return photo;
}

/** A client's photos, newest date first (photos on the same date: newest added first). */
export async function listPhotos(clientId: string): Promise<Photo[]> {
  const photos = await db.photos.where('clientId').equals(clientId).toArray();
  return photos.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

export function updatePhoto(id: string, patch: Partial<Pick<Photo, 'date' | 'note'>>) {
  return db.photos.update(id, { ...patch, ...(patch.note !== undefined ? { note: patch.note.trim() } : {}) });
}

export function deletePhoto(id: string) {
  return db.photos.delete(id);
}

export function countPhotos(clientId: string) {
  return db.photos.where('clientId').equals(clientId).count();
}
