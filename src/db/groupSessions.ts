import { db, type Session } from './db';
import { listPrograms } from './programs';
import { activeSession, finishSession, listSessions, startSession } from './sessions';

/**
 * A group session is one ordinary session per person, all sharing a
 * groupSessionId. So each person keeps their own program, sets, history,
 * notes and to-dos, and their client page shows it like any other session.
 */

export interface GroupPick {
  clientId: string;
  programId: string;
}

/** The program to suggest for a client: the one they did most recently, else their first. */
export async function defaultProgramFor(clientId: string): Promise<string | null> {
  const programs = await listPrograms(clientId);
  if (programs.length === 0) return null;
  const ids = new Set(programs.map((p) => p.id));
  const last = (await listSessions(clientId)).find((s) => ids.has(s.programId));
  return last?.programId ?? programs[0].id;
}

async function join(groupSessionId: string, name: string, position: number, pick: GroupPick): Promise<Session> {
  if (await activeSession(pick.clientId)) throw new Error('This client already has a session in progress.');
  const s = await startSession(pick.clientId, pick.programId);
  const patch = { groupSessionId, groupName: name, groupPosition: position };
  await db.sessions.update(s.id, patch);
  return { ...s, ...patch };
}

/** Starts a session for each person, linked together. Returns the group session's id. */
export async function startGroupSession(name: string, picks: GroupPick[]): Promise<string> {
  if (picks.length === 0) throw new Error('Pick at least one person');
  for (const p of picks) {
    if (await activeSession(p.clientId)) {
      const c = await db.clients.get(p.clientId);
      throw new Error(`${c?.name ?? 'A client'} already has a session in progress.`);
    }
  }
  const id = crypto.randomUUID();
  for (const [i, p] of picks.entries()) await join(id, name, i, p);
  return id;
}

/** Everyone in a group session, in name-strip order. */
export async function listGroupMembers(groupSessionId: string): Promise<Session[]> {
  const list = await db.sessions.where('groupSessionId').equals(groupSessionId).toArray();
  return list.sort((a, b) => a.groupPosition - b.groupPosition || a.createdAt - b.createdAt);
}

/** Adds a late arrival to a group session that's under way. */
export async function addToGroupSession(groupSessionId: string, pick: GroupPick): Promise<Session> {
  const members = await listGroupMembers(groupSessionId);
  if (members.length === 0) throw new Error('This group session no longer exists');
  const last = members[members.length - 1];
  return join(groupSessionId, last.groupName, last.groupPosition + 1, pick);
}

/** Finishes everyone still going (each person's to-dos go to the To Do tab). */
export async function finishGroupSession(groupSessionId: string): Promise<void> {
  for (const s of await listGroupMembers(groupSessionId)) {
    if (s.finishedAt === null) await finishSession(s.id);
  }
}

/** The group session (if any) that any of these clients is in right now. */
export async function activeGroupSessionFor(clientIds: string[]): Promise<string | null> {
  for (const id of clientIds) {
    const s = await activeSession(id);
    if (s?.groupSessionId) return s.groupSessionId;
  }
  return null;
}
