import { db, type ClientGroup } from './db';

export interface GroupInput {
  name: string;
  clientIds: string[];
}

function clean(input: GroupInput) {
  const name = input.name.trim();
  if (!name) throw new Error('Give the group a name, e.g. Weekend group');
  const clientIds = [...new Set(input.clientIds)];
  if (clientIds.length < 2) throw new Error('Pick at least two people');
  return { name, clientIds };
}

export async function createGroup(input: GroupInput): Promise<ClientGroup> {
  const now = Date.now();
  const group: ClientGroup = { id: crypto.randomUUID(), ...clean(input), createdAt: now, updatedAt: now };
  await db.groups.add(group);
  return group;
}

export async function updateGroup(id: string, input: GroupInput) {
  await db.groups.update(id, { ...clean(input), updatedAt: Date.now() });
}

/** Deletes the saved group only. Today/Tomorrow rows already made from it stay. */
export async function deleteGroup(id: string) {
  await db.groups.delete(id);
}

export async function listGroups(): Promise<ClientGroup[]> {
  return (await db.groups.toArray()).sort((a, b) => a.name.localeCompare(b.name));
}
