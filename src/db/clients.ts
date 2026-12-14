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
