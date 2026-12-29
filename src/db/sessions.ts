import { db, type ProgramExercise, type Session, type SessionEntry, type SetLog, type Todo } from './db';
import { addExercise, addSuperset, getProgram, listProgramItems, type ExerciseInput, type SupersetInput } from './programs';

/** The set values a program exercise asks for. */
function targetSet(ex: ProgramExercise, i: number): SetLog {
  const own = ex.setTargets?.[i] ?? ex.setTargets?.[ex.setTargets.length - 1];
  if (own) return { ...own, done: false };
  return {
    reps: ex.reps,
    weightLb: ex.weightLb,
    weightLabel: ex.weightLabel,
    seconds: ex.seconds,
    distance: ex.distance,
    done: false,
  };
}

/**
 * Makes the session entry for one program exercise. Values come from the same
 * exercise in the last session (set by set), or from the program's targets if
 * it hasn't been done before. The number of sets comes from the program.
 */
export function buildEntry(ex: ProgramExercise, setCount: number, groupRest: number | null, previous?: SessionEntry): SessionEntry {
  const prevSets = previous?.sets ?? [];
  const sets = Array.from({ length: Math.max(1, setCount) }, (_, i) => {
    const prev = prevSets[i] ?? prevSets[prevSets.length - 1];
    const base = prev ?? targetSet(ex, i);
    return {
      reps: base.reps,
      weightLb: base.weightLb,
      // If the program switched between pounds and "Other", use the program's value.
      weightLabel: base.weightLabel || ex.weightLabel,
      seconds: base.seconds,
      distance: base.distance,
      done: false,
    };
  });
  return {
    exerciseId: ex.id,
    name: ex.name,
    type: ex.type,
    weightMode: ex.weightMode,
    distanceUnit: ex.distanceUnit,
    notes: ex.notes,
    restSeconds: groupRest ?? ex.restSeconds,
    groupId: ex.groupId,
    sets,
  };
}

/** The most recent session of this program for this client (any, finished or not). */
export async function lastSessionOf(clientId: string, programId: string, excludeId?: string) {
  const sessions = await db.sessions.where('programId').equals(programId).toArray();
  return sessions
    .filter((s) => s.clientId === clientId && s.id !== excludeId)
    .sort((a, b) => b.startedAt - a.startedAt)[0];
}

/** Starts a session from a program, pre-filled from the last session of it. */
export async function startSession(clientId: string, programId: string): Promise<Session> {
  return db.transaction('rw', [db.sessions, db.programs, db.exercises, db.supersets], async () => {
    const program = await getProgram(programId);
    if (!program) throw new Error('Program not found');
    const [items, last] = await Promise.all([listProgramItems(programId), lastSessionOf(clientId, programId)]);
    const findPrev = (exerciseId: string) => last?.entries.find((e) => e.exerciseId === exerciseId);

    const entries: SessionEntry[] = [];
    for (const item of items) {
      if (item.kind === 'exercise') {
        entries.push(buildEntry(item.exercise, item.exercise.sets, null, findPrev(item.id)));
      } else {
        for (const ex of item.exercises) {
          entries.push(buildEntry(ex, item.superset.rounds, item.superset.restSeconds, findPrev(ex.id)));
        }
      }
    }
    const now = Date.now();
    const session: Session = {
      id: crypto.randomUUID(),
      clientId,
      programId,
      programName: program.name,
      startedAt: now,
      finishedAt: null,
      notes: '',
      todoText: '',
      entries,
      supersets: items.flatMap((i) =>
        i.kind === 'superset' && i.exercises.length ? [{ id: i.id, restSeconds: i.superset.restSeconds }] : [],
      ),
      groupSessionId: null,
      groupName: '',
      groupPosition: 0,
      createdAt: now,
      updatedAt: now,
    };
    await db.sessions.add(session);
    return session;
  });
}

export function getSession(id: string) {
  return db.sessions.get(id);
}

/** A client's sessions, newest first. */
export async function listSessions(clientId: string): Promise<Session[]> {
  return (await db.sessions.where('clientId').equals(clientId).toArray()).sort((a, b) => b.startedAt - a.startedAt);
}

/** The client's unfinished session, if any. */
export async function activeSession(clientId: string): Promise<Session | undefined> {
  return (await listSessions(clientId)).find((s) => s.finishedAt === null);
}

/**
 * Reads the session, lets `change` edit it, and saves it, all in one
 * transaction so quick taps never overwrite each other.
 */
async function modify(id: string, change: (s: Session) => void): Promise<void> {
  await db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(id);
    if (!s) return;
    change(s);
    s.updatedAt = Date.now();
    await db.sessions.put(s);
  });
}

export function updateSet(sessionId: string, entryIndex: number, setIndex: number, patch: Partial<SetLog>) {
  return modify(sessionId, (s) => {
    const set = s.entries[entryIndex]?.sets[setIndex];
    if (set) Object.assign(set, patch);
  });
}

/** Adds a set to a regular exercise, copying the values of its last set. */
export function addSet(sessionId: string, entryIndex: number) {
  return modify(sessionId, (s) => {
    const sets = s.entries[entryIndex]?.sets;
    if (sets?.length) sets.push({ ...sets[sets.length - 1], done: false });
  });
}

/** Removes the last set (at least one stays). */
export function removeSet(sessionId: string, entryIndex: number) {
  return modify(sessionId, (s) => {
    const sets = s.entries[entryIndex]?.sets;
    if (sets && sets.length > 1) sets.pop();
  });
}

/** Adds a round to a superset: one more set for each of its exercises. */
export function addRound(sessionId: string, groupId: string) {
  return modify(sessionId, (s) => {
    const sup = s.supersets.find((x) => x.id === groupId);
    if (sup) sup.rounds = roundsOf(s, groupId) + 1;
    for (const e of s.entries.filter((e) => e.groupId === groupId)) e.sets.push({ ...e.sets[e.sets.length - 1], done: false });
  });
}

export function removeRound(sessionId: string, groupId: string) {
  return modify(sessionId, (s) => {
    const sup = s.supersets.find((x) => x.id === groupId);
    if (sup) sup.rounds = Math.max(1, roundsOf(s, groupId) - 1);
    for (const e of s.entries.filter((e) => e.groupId === groupId)) if (e.sets.length > 1) e.sets.pop();
  });
}

/**
 * Changes an exercise's notes (e.g. seat height). In the program's most recent
 * session the program's exercise is updated too, so the notes are there next
 * time and when sharing. Editing an older session leaves the program alone.
 */
export async function setEntryNotes(sessionId: string, entryIndex: number, notes: string): Promise<void> {
  await db.transaction('rw', db.sessions, db.exercises, async () => {
    const s = await db.sessions.get(sessionId);
    const entry = s?.entries[entryIndex];
    if (!s || !entry) return;
    const now = Date.now();
    entry.notes = notes.trim();
    s.updatedAt = now;
    await db.sessions.put(s);
    if ((await lastSessionOf(s.clientId, s.programId))?.id === s.id) await db.exercises.update(entry.exerciseId, { notes: entry.notes, updatedAt: now });
  });
}

export function setSessionNotes(sessionId: string, notes: string) {
  return modify(sessionId, (s) => {
    const before = s.notes.trim();
    s.notes = notes;
    if (notes.trim() === before) return;
    if (s.finishedAt === null) delete s.noteAlert; // a new note: finishing decides again
    else if (!before && s.noteAlert === undefined) s.noteAlert = true; // written after finishing
  });
}

/** True while this session's notes should show as an alert for its client. */
export function hasNoteAlert(s: Session): boolean {
  return s.finishedAt !== null && s.noteAlert === true && s.notes.trim() !== '';
}

/** Takes the alert away. The notes stay on the past session. */
export function removeNoteAlert(sessionId: string) {
  return modify(sessionId, (s) => {
    s.noteAlert = false;
  });
}

/** Adds the alert's notes to the end of the client's own notes, then takes the alert away. */
export async function keepNoteAlert(sessionId: string): Promise<void> {
  await db.transaction('rw', db.sessions, db.clients, async () => {
    const s = await db.sessions.get(sessionId);
    const client = s && (await db.clients.get(s.clientId));
    if (!client || !hasNoteAlert(s)) return; // e.g. a second quick tap
    const now = Date.now();
    await db.clients.update(client.id, { notes: [client.notes, s.notes.trim()].filter(Boolean).join('\n'), updatedAt: now });
    await db.sessions.update(s.id, { noteAlert: false, updatedAt: now });
  });
}

export function setSessionTodoText(sessionId: string, todoText: string) {
  return modify(sessionId, (s) => {
    s.todoText = todoText;
  });
}

/** Splits the to-do box into items: one per non-empty line. */
export function todoLines(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim().replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);
}

/**
 * Finishes the session. Each line in its to-do box becomes an item on the To
 * Do list (only the first time it is finished, so nothing is added twice).
 */
export async function finishSession(sessionId: string): Promise<void> {
  await db.transaction('rw', db.sessions, db.todos, async () => {
    const s = await db.sessions.get(sessionId);
    if (!s || s.finishedAt !== null) return;
    const now = Date.now();
    const alreadyAdded = (await db.todos.where('createdAt').aboveOrEqual(0).toArray()).some((t) => t.sessionId === s.id);
    if (!alreadyAdded) {
      // Each line gets its own millisecond so the To Do list keeps the typed order.
      const todos: Todo[] = todoLines(s.todoText ?? '').map((text, i) => ({
        id: crypto.randomUUID(),
        text,
        clientId: s.clientId,
        sessionId: s.id,
        done: 0,
        createdAt: now + i,
        doneAt: null,
      }));
      await db.todos.bulkAdd(todos);
    }
    s.finishedAt = now;
    if (s.noteAlert === undefined && s.notes.trim()) s.noteAlert = true;
    s.updatedAt = now;
    await db.sessions.put(s);
  });
}

export function reopenSession(sessionId: string) {
  return modify(sessionId, (s) => {
    s.finishedAt = null;
  });
}

export async function deleteSession(sessionId: string) {
  await db.sessions.delete(sessionId);
}

/** Adds a new exercise to the session's program and to the session itself. */
export async function addExerciseToSession(sessionId: string, input: ExerciseInput): Promise<void> {
  const session = await getSession(sessionId);
  if (!session) return;
  const program = await getProgram(session.programId);
  const exercise = program
    ? await addExercise(session.programId, { ...input, groupId: null })
    : // The program was deleted: still log it in this session.
      ({ ...input, id: crypto.randomUUID(), programId: session.programId, position: 0, createdAt: 0, updatedAt: 0 } as ProgramExercise);
  await modify(sessionId, (s) => {
    s.entries.push(buildEntry({ ...exercise, groupId: null }, exercise.sets, null));
  });
}

/** How many sets are ticked off, out of how many. */
export function progress(session: Session): { done: number; total: number } {
  const sets = session.entries.flatMap((e) => e.sets);
  return { done: sets.filter((s) => s.done).length, total: sets.length };
}

// ---- Supersets during a session ----

/**
 * Adds a new, empty superset to the session, and to its program too (like
 * exercises added during a session). Returns the superset's id.
 */
export async function addSupersetToSession(sessionId: string, input: SupersetInput): Promise<string> {
  const session = await getSession(sessionId);
  if (!session) throw new Error('Session not found');
  const program = await getProgram(session.programId);
  const id = program ? (await addSuperset(session.programId, input)).id : crypto.randomUUID();
  const rounds = Math.max(1, Math.round(input.rounds));
  const restSeconds = Math.max(0, Math.round(input.restSeconds));
  await modify(sessionId, (s) => {
    s.supersets.push({ id, restSeconds, rounds });
  });
  return id;
}

/** How many rounds a superset in the session has right now. */
export function roundsOf(session: Session, groupId: string): number {
  const members = session.entries.filter((e) => e.groupId === groupId);
  if (members.length) return Math.max(...members.map((e) => e.sets.length));
  return session.supersets.find((s) => s.id === groupId)?.rounds ?? 3;
}

/**
 * Adds a new exercise to a superset in the session (after its other
 * exercises), with one set per round. It is also added to the program's
 * superset if that still exists.
 */
export async function addExerciseToSessionSuperset(sessionId: string, groupId: string, input: ExerciseInput): Promise<void> {
  const session = await getSession(sessionId);
  if (!session) return;
  const programSuperset = await db.supersets.get(groupId);
  const exercise = programSuperset
    ? await addExercise(programSuperset.programId, { ...input, groupId })
    : ({ ...input, groupId, id: crypto.randomUUID(), programId: session.programId, position: 0, createdAt: 0, updatedAt: 0 } as ProgramExercise);
  await modify(sessionId, (s) => {
    const sup = s.supersets.find((x) => x.id === groupId);
    const entry = buildEntry({ ...exercise, groupId }, roundsOf(s, groupId), sup?.restSeconds ?? 0);
    const lastMember = s.entries.map((e) => e.groupId).lastIndexOf(groupId);
    if (lastMember >= 0) s.entries.splice(lastMember + 1, 0, entry);
    else s.entries.push(entry);
  });
}

/** Changes a superset's rounds and rest for this session. */
export function updateSessionSuperset(sessionId: string, groupId: string, input: SupersetInput) {
  return modify(sessionId, (s) => {
    const rounds = Math.max(1, Math.round(input.rounds));
    const restSeconds = Math.max(0, Math.round(input.restSeconds));
    const sup = s.supersets.find((x) => x.id === groupId);
    if (sup) Object.assign(sup, { restSeconds, rounds });
    for (const e of s.entries.filter((e) => e.groupId === groupId)) {
      e.restSeconds = restSeconds;
      while (e.sets.length < rounds) e.sets.push({ ...e.sets[e.sets.length - 1], done: false });
      if (e.sets.length > rounds) e.sets.length = rounds;
    }
  });
}

/** Removes a superset and its exercises from this session only (the program keeps it). */
export function removeSupersetFromSession(sessionId: string, groupId: string) {
  return modify(sessionId, (s) => {
    s.entries = s.entries.filter((e) => e.groupId !== groupId);
    s.supersets = s.supersets.filter((x) => x.id !== groupId);
  });
}
