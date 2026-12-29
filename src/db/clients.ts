import { db, type Client } from './db';

export interface ClientInput {
  name: string;
  notes?: string;
}

function cleanName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (!trimmed) throw new Error('Client name is required');
  return trimmed;
}

export async function addClient(input: ClientInput): Promise<Client> {
  const now = Date.now();
  const client: Client = {
    id: crypto.randomUUID(),
    name: cleanName(input.name),
    notes: input.notes?.trim() ?? '',
    archived: 0,
    createdAt: now,
    updatedAt: now,
  };
  await db.clients.add(client);
  return client;
}

export async function updateClient(id: string, input: ClientInput): Promise<void> {
  const changed = await db.clients.update(id, {
    name: cleanName(input.name),
    notes: input.notes?.trim() ?? '',
    updatedAt: Date.now(),
  });
  if (!changed) throw new Error('Client not found');
}

export async function setArchived(id: string, archived: boolean): Promise<void> {
  await db.clients.update(id, { archived: archived ? 1 : 0, updatedAt: Date.now() });
}

/** Puts a client on or off the leaderboard, or changes the name it shows. */
export async function setLeaderboard(id: string, change: { onLeaderboard?: boolean; nickname?: string }): Promise<void> {
  await db.clients.update(id, { ...change, updatedAt: Date.now() });
}

export function getClient(id: string) {
  return db.clients.get(id);
}

/** Active (or archived) clients sorted by name, optionally filtered by a search. */
export async function listClients(opts: { archived: boolean; search?: string }): Promise<Client[]> {
  const all = await db.clients.where('archived').equals(opts.archived ? 1 : 0).toArray();
  const q = opts.search?.trim().toLowerCase() ?? '';
  return all
    .filter((c) => !q || c.name.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

export async function countArchived(): Promise<number> {
  return db.clients.where('archived').equals(1).count();
}

/** What deleting a client would remove, for the confirm window. */
export async function clientDataCounts(id: string) {
  const [programs, sessions, photos, todos, homework] = await Promise.all([
    db.programs.where('clientId').equals(id).count(),
    db.sessions.where('clientId').equals(id).count(),
    db.photos.where('clientId').equals(id).count(),
    db.todos.filter((t) => t.clientId === id).count(),
    db.homework.where('clientId').equals(id).count(),
  ]);
  return { programs, sessions, photos, todos, homework };
}

/**
 * Deletes an archived client and everything that is theirs: programs (with
 * exercises and supersets), sessions, photos, homework and to-dos. They are also taken
 * off day lists and saved groups; a saved group left with fewer than two
 * people is deleted. All or nothing. Other clients' data is never touched,
 * including the other people's sessions from a group session.
 */
export async function deleteClient(id: string): Promise<void> {
  await db.transaction(
    'rw',
    [db.clients, db.programs, db.exercises, db.supersets, db.sessions, db.photos, db.todos, db.dayClients, db.groups, db.homework],
    async () => {
      const client = await db.clients.get(id);
      if (!client) return;
      if (client.archived !== 1) throw new Error('Archive the client before deleting them');
      const programIds = await db.programs.where('clientId').equals(id).primaryKeys();
      await db.exercises.where('programId').anyOf(programIds).delete();
      await db.supersets.where('programId').anyOf(programIds).delete();
      await db.programs.bulkDelete(programIds);
      await db.sessions.where('clientId').equals(id).delete();
      await db.photos.where('clientId').equals(id).delete();
      await db.homework.where('clientId').equals(id).delete();
      await db.todos.filter((t) => t.clientId === id).delete();
      for (const row of await db.dayClients.where('clientIds').equals(id).toArray()) {
        const left = row.clientIds.filter((c) => c !== id);
        if (left.length === 0) await db.dayClients.delete(row.id);
        else await db.dayClients.update(row.id, { clientIds: left });
      }
      for (const g of await db.groups.toArray()) {
        if (!g.clientIds.includes(id)) continue;
        const left = g.clientIds.filter((c) => c !== id);
        if (left.length < 2) await db.groups.delete(g.id);
        else await db.groups.update(g.id, { clientIds: left, updatedAt: Date.now() });
      }
      await db.clients.delete(id);
    },
  );
}
