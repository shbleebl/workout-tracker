import { unzip, zip, strFromU8, strToU8, type Unzipped, type Zippable } from 'fflate';
import { db, type Client, type ClientGroup, type DayClient, type Homework, type Photo, type Program, type ProgramExercise, type Session, type Superset, type Todo } from '../db/db';

/**
 * Backup file: one .zip holding
 *   data.json            every record, photos without their image data
 *   photos/<id>.jpg      each photo, full size
 *   photos/<id>-thumb.jpg  its small grid version
 */
export const BACKUP_FORMAT = 'workout-tracker-backup';
export const BACKUP_VERSION = 1;

export type PhotoMeta = Omit<Photo, 'blob' | 'thumb'>;

export interface BackupData {
  clients: Client[];
  programs: Program[];
  exercises: ProgramExercise[];
  supersets: Superset[];
  sessions: Session[];
  todos: Todo[];
  dayClients: DayClient[];
  groups: ClientGroup[];
  homework: Homework[];
  photos: Photo[];
}

interface DataJson {
  format: typeof BACKUP_FORMAT;
  version: number;
  /** Database version the records came from. */
  dbVersion: number;
  exportedAt: number;
  tables: Omit<BackupData, 'photos'> & { photos: PhotoMeta[] };
}

export interface BackupSummary {
  exportedAt: number;
  clients: number;
  sessions: number;
  photos: number;
}

const TABLES = ['clients', 'programs', 'exercises', 'supersets', 'sessions', 'todos', 'dayClients', 'groups', 'homework', 'photos'] as const;

export function summarize(data: BackupData, exportedAt: number): BackupSummary {
  return { exportedAt, clients: data.clients.length, sessions: data.sessions.length, photos: data.photos.length };
}

/** Reads every table. */
export async function collectData(): Promise<BackupData> {
  return db.transaction('r', TABLES.map((t) => db.table(t)), async () => {
    const out = {} as Record<(typeof TABLES)[number], unknown[]>;
    for (const t of TABLES) out[t] = await db.table(t).toArray();
    return out as unknown as BackupData;
  });
}

const run = <T,>(fn: (cb: (err: Error | null, data: T) => void) => void) =>
  new Promise<T>((res, rej) => fn((err, data) => (err ? rej(err) : res(data))));

/** Builds the .zip. Photos are already JPEG, so they're stored without compressing again (faster). */
export async function makeBackupZip(data: BackupData, exportedAt = Date.now()): Promise<Uint8Array> {
  const files: Zippable = {};
  const photoMeta: PhotoMeta[] = [];
  for (const p of data.photos) {
    const { blob, thumb, ...meta } = p;
    photoMeta.push(meta);
    files[`photos/${p.id}.jpg`] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
    files[`photos/${p.id}-thumb.jpg`] = [new Uint8Array(await thumb.arrayBuffer()), { level: 0 }];
  }
  const json: DataJson = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    dbVersion: db.verno,
    exportedAt,
    tables: { ...data, photos: photoMeta },
  };
  files['data.json'] = [strToU8(JSON.stringify(json)), { level: 6 }];
  return run<Uint8Array>((cb) => zip(files, cb));
}

/** Reads a backup .zip. Throws an Error with a message for the trainer if it isn't one. */
export async function readBackupZip(bytes: Uint8Array): Promise<{ data: BackupData; exportedAt: number }> {
  let files: Unzipped;
  try {
    files = await run<Unzipped>((cb) => unzip(bytes, cb));
  } catch {
    throw new Error('This file isn’t a backup from this app (it couldn’t be opened as a .zip).');
  }
  const raw = files['data.json'];
  if (!raw) throw new Error('This file isn’t a backup from this app (no data.json inside).');
  let json: DataJson;
  try {
    json = JSON.parse(strFromU8(raw));
  } catch {
    throw new Error('The backup file is damaged (data.json can’t be read).');
  }
  if (json.format !== BACKUP_FORMAT) throw new Error('This file isn’t a backup from this app.');
  if (json.version > BACKUP_VERSION || json.dbVersion > db.verno) {
    throw new Error('This backup was made by a newer version of the app. Update the app (Settings shows “Update now” when one is ready), then try again.');
  }
  const photos: Photo[] = [];
  for (const meta of json.tables.photos ?? []) {
    const full = files[`photos/${meta.id}.jpg`];
    if (!full) throw new Error('The backup file is damaged (a photo is missing).');
    const thumb = files[`photos/${meta.id}-thumb.jpg`] ?? full;
    photos.push({ ...meta, blob: new Blob([full], { type: 'image/jpeg' }), thumb: new Blob([thumb], { type: 'image/jpeg' }) });
  }
  const t = json.tables;
  return {
    exportedAt: json.exportedAt,
    data: {
      clients: t.clients ?? [],
      programs: t.programs ?? [],
      exercises: t.exercises ?? [],
      supersets: t.supersets ?? [],
      sessions: (t.sessions ?? []).map((s) => ({
        ...s,
        todoText: s.todoText ?? '',
        groupSessionId: s.groupSessionId ?? null,
        groupName: s.groupName ?? '',
        groupPosition: s.groupPosition ?? 0,
      })),
      todos: t.todos ?? [],
      // Backups from before groups have one clientId per row.
      dayClients: (t.dayClients ?? []).map((d) => {
        const old = d as DayClient & { clientId?: string };
        const { clientId, ...rest } = old;
        return { ...rest, clientIds: old.clientIds ?? (clientId ? [clientId] : []), name: old.name ?? '', groupId: old.groupId ?? null };
      }),
      groups: t.groups ?? [],
      homework: t.homework ?? [],
      photos,
    },
  };
}

/** Replaces everything on this device with the backup, all at once (all or nothing). */
export async function restoreData(data: BackupData): Promise<void> {
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear();
      await db.table(t).bulkAdd(data[t] as unknown[]);
    }
  });
}

export function backupFileName(t = Date.now()) {
  const d = new Date(t);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `workout-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.zip`;
}

const LAST_KEY = 'lastBackupAt';
export const lastBackupAt = () => Number(localStorage.getItem(LAST_KEY)) || null;
export const rememberBackup = (t: number) => localStorage.setItem(LAST_KEY, String(t));

/**
 * Hands the file to the iPad: the share sheet (Save to Files, AirDrop…) where
 * available, otherwise a normal download. Returns false if the trainer cancelled.
 */
export async function saveFile(bytes: Uint8Array, name: string, type = 'application/zip'): Promise<boolean> {
  const file = new File([bytes as Uint8Array<ArrayBuffer>], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return true;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false;
      // Fall through to a download if sharing failed for another reason.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
