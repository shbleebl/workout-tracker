import { db, type ExerciseType, type DistanceUnit, type WeightMode, type Program, type ProgramExercise } from './db';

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

/** Deletes a program and its exercises. (Logged sessions are kept separately.) */
export async function deleteProgram(id: string): Promise<void> {
  await db.transaction('rw', db.programs, db.exercises, async () => {
    await db.exercises.where('programId').equals(id).delete();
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
};

function cleanExercise(input: ExerciseInput): ExerciseInput {
  if (input.type === 'weight' && input.weightMode === 'label' && !input.weightLabel.trim()) {
    throw new Error('Enter the band or weight, e.g. Red band');
  }
  const nonNeg = (n: number) => (Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0);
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
  };
}

export function listExercises(programId: string): Promise<ProgramExercise[]> {
  return db.exercises.where('programId').equals(programId).sortBy('position');
}

/** Adds an exercise to the end of a program. */
export async function addExercise(programId: string, input: ExerciseInput): Promise<ProgramExercise> {
  return db.transaction('rw', db.exercises, async () => {
    const existing = await listExercises(programId);
    const now = Date.now();
    const exercise: ProgramExercise = {
      ...cleanExercise(input),
      id: crypto.randomUUID(),
      programId,
      position: existing.length ? existing[existing.length - 1].position + 1 : 0,
      createdAt: now,
      updatedAt: now,
    };
    await db.exercises.add(exercise);
    return exercise;
  });
}

export async function updateExercise(id: string, input: ExerciseInput): Promise<void> {
  await db.exercises.update(id, { ...cleanExercise(input), updatedAt: Date.now() });
}

export async function deleteExercise(id: string): Promise<void> {
  await db.exercises.delete(id);
}

/** Moves an exercise one place up (-1) or down (+1) by swapping with its neighbour. */
export async function moveExercise(id: string, direction: -1 | 1): Promise<void> {
  await db.transaction('rw', db.exercises, async () => {
    const ex = await db.exercises.get(id);
    if (!ex) return;
    const list = await listExercises(ex.programId);
    const i = list.findIndex((e) => e.id === id);
    const other = list[i + direction];
    if (!other) return;
    await db.exercises.update(ex.id, { position: other.position });
    await db.exercises.update(other.id, { position: ex.position });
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
