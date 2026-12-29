import {
  db,
  type DistanceUnit,
  type ExerciseType,
  type Program,
  type ProgramExercise,
  type Superset,
  type WeightMode,
} from './db';

function cleanName(name: string, what: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (!trimmed) throw new Error(`${what} name is required`);
  return trimmed;
}

// ---- Programs ----

export async function createProgram(clientId: string, name: string): Promise<Program> {
  const now = Date.now();
  const program: Program = { id: crypto.randomUUID(), clientId, name: cleanName(name, 'Program'), createdAt: now, updatedAt: now };
  await db.programs.add(program);
  return program;
}

export async function renameProgram(id: string, name: string): Promise<void> {
  await db.programs.update(id, { name: cleanName(name, 'Program'), updatedAt: Date.now() });
}

/** Deletes a program, its exercises and supersets. (Logged sessions are kept separately.) */
export async function deleteProgram(id: string): Promise<void> {
  await db.transaction('rw', db.programs, db.exercises, db.supersets, async () => {
    await db.exercises.where('programId').equals(id).delete();
    await db.supersets.where('programId').equals(id).delete();
    await db.programs.delete(id);
  });
}

export function getProgram(id: string) {
  return db.programs.get(id);
}

export interface ProgramSummary extends Program {
  exerciseCount: number;
}

/** A client's programs in the order they were created, with exercise counts. */
export async function listPrograms(clientId: string): Promise<ProgramSummary[]> {
  const programs = await db.programs.where('clientId').equals(clientId).sortBy('createdAt');
  return Promise.all(
    programs.map(async (p) => ({ ...p, exerciseCount: await db.exercises.where('programId').equals(p.id).count() })),
  );
}

// ---- Exercises ----

export interface ExerciseInput {
  name: string;
  type: ExerciseType;
  sets: number;
  reps: number;
  weightMode: WeightMode;
  weightLb: number;
  weightLabel: string;
  seconds: number;
  distance: number;
  distanceUnit: DistanceUnit;
  notes: string;
  restSeconds: number; // 0 = no default rest
  groupId: string | null; // superset id, or null
}

export const defaultExercise: ExerciseInput = {
  name: '',
  type: 'weight',
  sets: 3,
  reps: 10,
  weightMode: 'lb',
  weightLb: 0,
  weightLabel: '',
  seconds: 30,
  distance: 1,
  distanceUnit: 'mi',
  notes: '',
  restSeconds: 0,
  groupId: null,
};

const nonNeg = (n: number) => (Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0);

export function cleanExercise(input: ExerciseInput): ExerciseInput {
  if (input.type === 'weight' && input.weightMode === 'label' && !input.weightLabel.trim()) {
    throw new Error('Enter the band or weight, e.g. Red band');
  }
  return {
    name: cleanName(input.name, 'Exercise'),
    type: input.type,
    sets: Math.max(1, Math.round(nonNeg(input.sets))),
    reps: Math.round(nonNeg(input.reps)),
    weightMode: input.weightMode,
    weightLb: nonNeg(input.weightLb),
    weightLabel: input.weightLabel.trim().replace(/\s+/g, ' '),
    seconds: Math.round(nonNeg(input.seconds)),
    distance: nonNeg(input.distance),
    distanceUnit: input.distanceUnit,
    notes: (input.notes ?? '').trim(),
    restSeconds: Math.round(nonNeg(input.restSeconds ?? 0)),
    groupId: input.groupId ?? null,
  };
}

// ---- Program layout: regular exercises and supersets in one order ----

export type ProgramItem =
  | { kind: 'exercise'; id: string; position: number; exercise: ProgramExercise }
  | { kind: 'superset'; id: string; position: number; superset: Superset; exercises: ProgramExercise[] };

const byPosition = (a: { position: number; createdAt: number }, b: { position: number; createdAt: number }) =>
  a.position - b.position || a.createdAt - b.createdAt;

/** The program top to bottom: regular exercises and supersets (with their exercises). */
export async function listProgramItems(programId: string): Promise<ProgramItem[]> {
  const [exercises, supersets] = await Promise.all([
    db.exercises.where('programId').equals(programId).toArray(),
    db.supersets.where('programId').equals(programId).toArray(),
  ]);
  const supersetIds = new Set(supersets.map((s) => s.id));
  const loose = exercises.filter((e) => !e.groupId || !supersetIds.has(e.groupId)).sort(byPosition);
  const rows: { item: ProgramItem; createdAt: number }[] = [
    ...loose.map((e) => ({
      item: { kind: 'exercise' as const, id: e.id, position: e.position, exercise: e },
      createdAt: e.createdAt,
    })),
    ...supersets.map((s) => ({
      item: {
        kind: 'superset' as const,
        id: s.id,
        position: s.position,
        superset: s,
        exercises: exercises.filter((e) => e.groupId === s.id).sort(byPosition),
      },
      createdAt: s.createdAt,
    })),
  ];
  return rows
    .sort((a, b) => a.item.position - b.item.position || a.createdAt - b.createdAt)
    .map((r) => r.item);
}

/** Every exercise in program order, superset exercises in place. */
export async function listExercises(programId: string): Promise<ProgramExercise[]> {
  return (await listProgramItems(programId)).flatMap((i) => (i.kind === 'exercise' ? [i.exercise] : i.exercises));
}

async function nextTopPosition(programId: string): Promise<number> {
  const items = await listProgramItems(programId);
  return items.length ? Math.max(...items.map((i) => i.position)) + 1 : 0;
}

async function nextGroupPosition(groupId: string): Promise<number> {
  const members = await db.exercises.where('groupId').equals(groupId).toArray();
  return members.length ? Math.max(...members.map((e) => e.position)) + 1 : 0;
}

/** Writes positions 0, 1, 2... for program items in the given order. */
async function renumberItems(items: ProgramItem[]) {
  await Promise.all(
    items.map((item, i) =>
      item.kind === 'exercise' ? db.exercises.update(item.id, { position: i }) : db.supersets.update(item.id, { position: i }),
    ),
  );
}

const tables = () => [db.exercises, db.supersets];

/** Adds an exercise to the end of the program, or to the end of its superset. */
export async function addExercise(programId: string, input: ExerciseInput): Promise<ProgramExercise> {
  return db.transaction('rw', tables(), async () => {
    const clean = cleanExercise(input);
    const now = Date.now();
    const exercise: ProgramExercise = {
      ...clean,
      id: crypto.randomUUID(),
      programId,
      position: clean.groupId ? await nextGroupPosition(clean.groupId) : await nextTopPosition(programId),
      createdAt: now,
      updatedAt: now,
    };
    await db.exercises.add(exercise);
    return exercise;
  });
}

/** Saves changes. Moving into or out of a superset puts it at the end of its new place. */
export async function updateExercise(id: string, input: ExerciseInput): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    const existing = await db.exercises.get(id);
    if (!existing) return;
    const clean = cleanExercise(input);
    const changes: Partial<ProgramExercise> = { ...clean, updatedAt: Date.now() };
    // New targets typed in replace any set-by-set values from an import.
    const targets = ['type', 'reps', 'weightMode', 'weightLb', 'weightLabel', 'seconds', 'distance', 'distanceUnit'] as const;
    if (targets.some((k) => clean[k] !== existing[k])) changes.setTargets = undefined;
    if (clean.groupId !== existing.groupId) {
      changes.position = clean.groupId ? await nextGroupPosition(clean.groupId) : await nextTopPosition(existing.programId);
    }
    await db.exercises.update(id, changes);
  });
}

export async function deleteExercise(id: string): Promise<void> {
  await db.exercises.delete(id);
}

/**
 * Moves an exercise one place up (-1) or down (+1): within its superset if it
 * is in one, otherwise among the program's exercises and supersets.
 */
export async function moveExercise(id: string, direction: -1 | 1): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    const ex = await db.exercises.get(id);
    if (!ex) return;
    if (ex.groupId) {
      const members = (await db.exercises.where('groupId').equals(ex.groupId).toArray()).sort(byPosition);
      const i = members.findIndex((e) => e.id === id);
      if (!members[i + direction]) return;
      [members[i], members[i + direction]] = [members[i + direction], members[i]];
      await Promise.all(members.map((e, n) => db.exercises.update(e.id, { position: n })));
    } else {
      await moveItem(ex.programId, id, direction);
    }
  });
}

/** Moves a regular exercise or a whole superset one place up or down. */
export async function moveItem(programId: string, itemId: string, direction: -1 | 1): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    const items = await listProgramItems(programId);
    const i = items.findIndex((it) => it.id === itemId);
    if (i < 0 || !items[i + direction]) return;
    [items[i], items[i + direction]] = [items[i + direction], items[i]];
    await renumberItems(items);
  });
}

// ---- Supersets ----

export interface SupersetInput {
  rounds: number;
  restSeconds: number;
}

export const defaultSuperset: SupersetInput = { rounds: 3, restSeconds: 60 };

/**
 * Adds an empty superset at the end of the program, or, with `atItemId`, in
 * the place of that exercise or superset (which moves down one).
 */
export async function addSuperset(
  programId: string,
  input: SupersetInput = defaultSuperset,
  atItemId?: string,
): Promise<Superset> {
  return db.transaction('rw', tables(), async () => {
    const now = Date.now();
    const superset: Superset = {
      id: crypto.randomUUID(),
      programId,
      position: await nextTopPosition(programId),
      rounds: Math.max(1, Math.round(nonNeg(input.rounds))),
      restSeconds: Math.round(nonNeg(input.restSeconds)),
      createdAt: now,
      updatedAt: now,
    };
    await db.supersets.add(superset);
    if (atItemId) {
      const items = await listProgramItems(programId);
      const newItem = items.find((it) => it.id === superset.id)!;
      const rest = items.filter((it) => it.id !== superset.id);
      const at = rest.findIndex((it) => it.id === atItemId);
      if (at >= 0) await renumberItems([...rest.slice(0, at), newItem, ...rest.slice(at)]);
    }
    return superset;
  });
}

export async function updateSuperset(id: string, input: SupersetInput): Promise<void> {
  await db.supersets.update(id, {
    rounds: Math.max(1, Math.round(nonNeg(input.rounds))),
    restSeconds: Math.round(nonNeg(input.restSeconds)),
    updatedAt: Date.now(),
  });
}

/**
 * Deletes a superset. With keepExercises, its exercises become regular
 * exercises in the same place; otherwise they are deleted too.
 */
export async function deleteSuperset(id: string, keepExercises: boolean): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    const superset = await db.supersets.get(id);
    if (!superset) return;
    const items = await listProgramItems(superset.programId);
    const i = items.findIndex((it) => it.id === id);
    const item = items[i];
    if (!item || item.kind !== 'superset') return;
    if (keepExercises) {
      await Promise.all(item.exercises.map((e) => db.exercises.update(e.id, { groupId: null })));
      const unpacked: ProgramItem[] = item.exercises.map((e) => ({
        kind: 'exercise',
        id: e.id,
        position: 0,
        exercise: { ...e, groupId: null },
      }));
      await renumberItems([...items.slice(0, i), ...unpacked, ...items.slice(i + 1)]);
    } else {
      await db.exercises.bulkDelete(item.exercises.map((e) => e.id));
    }
    await db.supersets.delete(id);
  });
}

/** Every exercise name used in any of this client's programs, for suggestions. */
export async function exerciseNamesForClient(clientId: string): Promise<string[]> {
  const programIds = (await db.programs.where('clientId').equals(clientId).toArray()).map((p) => p.id);
  const exercises = await db.exercises.where('programId').anyOf(programIds).toArray();
  return [...new Set(exercises.map((e) => e.name))].sort((a, b) => a.localeCompare(b));
}

const commonLabels = ['Yellow band', 'Red band', 'Green band', 'Blue band', 'Black band'];

/** Typed weights (e.g. band colors) used in this client's programs, plus common band colors. */
export async function weightLabelsForClient(clientId: string): Promise<string[]> {
  const programIds = (await db.programs.where('clientId').equals(clientId).toArray()).map((p) => p.id);
  const used = (await db.exercises.where('programId').anyOf(programIds).toArray())
    .filter((e) => e.weightMode === 'label' && e.weightLabel)
    .map((e) => e.weightLabel);
  return [...new Set([...used, ...commonLabels])];
}
