import {
  db,
  type DistanceUnit,
  type ExerciseType,
  type Program,
  type ProgramExercise,
  type Session,
  type SetTarget,
  type Superset,
  type WeightMode,
} from '../db/db';
import { cleanExercise, listProgramItems, type ExerciseInput } from '../db/programs';
import { buildEntry, lastSessionOf } from '../db/sessions';
import { formatDuration, formatTarget } from './format';
import { formatSetShort } from './history';

/**
 * Sharing programs, two ways:
 * - as plain text for the client (a text message), and
 * - as a small `.workout.json` file another trainer imports into their app.
 * Only the programs go out: never the client's name, sessions or photos.
 */

export const SHARE_FORMAT = 'workout-tracker-programs';
export const SHARE_VERSION = 1;

/** An exercise as it travels in a shared file (no ids, no client). */
export type SharedExercise = Omit<ExerciseInput, 'groupId'> & {
  /** Only when the sets differ; otherwise the single values say it all. */
  setTargets?: SetTarget[];
};
export type SharedItem =
  | { kind: 'exercise'; exercise: SharedExercise }
  | { kind: 'superset'; rounds: number; restSeconds: number; exercises: SharedExercise[] };
export interface SharedProgram {
  name: string;
  items: SharedItem[];
}
export interface SharedFile {
  format: typeof SHARE_FORMAT;
  version: number;
  exportedAt: number;
  programs: SharedProgram[];
}

/**
 * An exercise with the weights and reps of the program's most recent session,
 * set by set: the same values the next session would start with. Never logged:
 * the program's own targets. Notes come from the program, which session edits update.
 */
function toShared(e: ProgramExercise, setCount: number, last?: Session): SharedExercise {
  const entry = buildEntry(e, setCount, null, last?.entries.find((x) => x.exerciseId === e.id));
  const sets: SetTarget[] = entry.sets.map(({ done: _done, ...values }) => values);
  const allSame = new Set(entry.sets.map((x) => formatSetShort(entry, x))).size === 1;
  return {
    name: e.name,
    type: e.type,
    sets: e.sets,
    weightMode: e.weightMode,
    ...sets[0],
    distanceUnit: e.distanceUnit,
    notes: e.notes,
    restSeconds: e.restSeconds,
    ...(allSame ? {} : { setTargets: sets }),
  };
}

/** Reads programs from the database, top to bottom, ready to share. */
export async function collectPrograms(programIds: string[]): Promise<SharedProgram[]> {
  const out: SharedProgram[] = [];
  for (const id of programIds) {
    const program = await db.programs.get(id);
    if (!program) continue;
    const last = await lastSessionOf(program.clientId, id);
    const items: SharedItem[] = [];
    for (const item of await listProgramItems(id)) {
      if (item.kind === 'exercise') items.push({ kind: 'exercise', exercise: toShared(item.exercise, item.exercise.sets, last) });
      else if (item.exercises.length)
        items.push({
          kind: 'superset',
          rounds: item.superset.rounds,
          restSeconds: item.superset.restSeconds,
          exercises: item.exercises.map((e) => toShared(e, item.superset.rounds, last)),
        });
    }
    out.push({ name: program.name, items });
  }
  return out;
}

// ---- Text for the client ----

function exerciseLine(e: SharedExercise, withSets: boolean) {
  return `${e.name}: ${formatTarget(e, { withSets })}`;
}

/**
 * A readable version for a text message, e.g.
 *   Day A
 *   1. Goblet squat: 3 × 10 @ 35 lb · rest 1:30
 *   2. Superset, 3 rounds · rest 1:00 after each round
 *      a. Push-up: 10 reps
 */
export function programsAsText(programs: SharedProgram[], { notes = false } = {}): string {
  return programs
    .map((p) => {
      const lines = [p.name];
      if (p.items.length === 0) lines.push('(no exercises yet)');
      p.items.forEach((item, i) => {
        const n = `${i + 1}.`;
        if (item.kind === 'exercise') {
          const e = item.exercise;
          lines.push(`${n} ${exerciseLine(e, true)}${e.restSeconds ? ` · rest ${formatDuration(e.restSeconds)}` : ''}`);
          if (notes && e.notes) lines.push(`   ${e.notes}`);
        } else {
          const rest = item.restSeconds ? ` · rest ${formatDuration(item.restSeconds)} after each round` : '';
          lines.push(`${n} Superset, ${item.rounds} ${item.rounds === 1 ? 'round' : 'rounds'}${rest}`);
          item.exercises.forEach((e, j) => {
            lines.push(`   ${String.fromCharCode(97 + j)}. ${exerciseLine(e, false)}`);
            if (notes && e.notes) lines.push(`      ${e.notes}`);
          });
        }
      });
      return lines.join('\n');
    })
    .join('\n\n');
}

// ---- File for another trainer ----

export function makeShareFile(programs: SharedProgram[], exportedAt = Date.now()): string {
  const file: SharedFile = { format: SHARE_FORMAT, version: SHARE_VERSION, exportedAt, programs };
  return JSON.stringify(file, null, 2);
}

/** "Day A + Day B.workout.json", or "4 programs.workout.json" for more than three. */
export function shareFileName(names: string[]): string {
  const base = names.length > 3 ? `${names.length} programs` : names.join(' + ');
  const safe = base.replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 80);
  return `${safe || 'Programs'}.workout.json`;
}

const TYPES: ExerciseType[] = ['weight', 'bodyweight', 'time', 'distance'];
const MODES: WeightMode[] = ['lb', 'label'];
const UNITS: DistanceUnit[] = ['mi', 'm'];
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

function readExercise(v: unknown): SharedExercise {
  const e = (v ?? {}) as Record<string, unknown>;
  const type = TYPES.includes(e.type as ExerciseType) ? (e.type as ExerciseType) : 'weight';
  let weightMode = MODES.includes(e.weightMode as WeightMode) ? (e.weightMode as WeightMode) : 'lb';
  if (weightMode === 'label' && !str(e.weightLabel).trim()) weightMode = 'lb';
  const { groupId: _ignored, ...clean } = cleanExercise({
    name: str(e.name) || 'Exercise',
    type,
    sets: num(e.sets),
    reps: num(e.reps),
    weightMode,
    weightLb: num(e.weightLb),
    weightLabel: str(e.weightLabel),
    seconds: num(e.seconds),
    distance: num(e.distance),
    distanceUnit: UNITS.includes(e.distanceUnit as DistanceUnit) ? (e.distanceUnit as DistanceUnit) : 'mi',
    notes: str(e.notes),
    restSeconds: num(e.restSeconds),
    groupId: null,
  });
  if (Array.isArray(e.setTargets) && e.setTargets.length) {
    const pos = (v: unknown) => Math.max(0, num(v));
    const setTargets = e.setTargets.slice(0, 50).map((x: Record<string, unknown> | null) => ({
      reps: Math.round(pos(x?.reps)),
      weightLb: pos(x?.weightLb),
      weightLabel: str(x?.weightLabel).trim() || clean.weightLabel,
      seconds: Math.round(pos(x?.seconds)),
      distance: pos(x?.distance),
    }));
    return { ...clean, setTargets };
  }
  return clean;
}

/** Reads a shared file, checking it really is one and that this app can read it. */
export function readShareFile(text: string): SharedFile {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('This isn’t a programs file from this app.');
  }
  if (raw?.format !== SHARE_FORMAT) {
    throw new Error(
      raw?.format === 'workout-tracker-backup'
        ? 'This is a full backup. Restore it in Settings › Backup instead.'
        : 'This isn’t a programs file from this app.',
    );
  }
  if (typeof raw.version !== 'number' || raw.version > SHARE_VERSION) {
    throw new Error('This file was made by a newer version of the app. Update the app, then try again.');
  }
  const programs = (Array.isArray(raw.programs) ? raw.programs : []).map((p: Record<string, unknown>) => ({
    name: str(p?.name).trim() || 'Program',
    items: (Array.isArray(p?.items) ? p.items : []).flatMap((it: Record<string, unknown>): SharedItem[] => {
      if (it?.kind === 'exercise') return [{ kind: 'exercise', exercise: readExercise(it.exercise) }];
      if (it?.kind === 'superset' && Array.isArray(it.exercises) && it.exercises.length)
        return [
          {
            kind: 'superset',
            rounds: Math.max(1, Math.round(num(it.rounds))),
            restSeconds: Math.round(num(it.restSeconds)),
            exercises: it.exercises.map(readExercise),
          },
        ];
      return [];
    }),
  }));
  if (programs.length === 0) throw new Error('This file has no programs in it.');
  return { format: SHARE_FORMAT, version: raw.version, exportedAt: num(raw.exportedAt), programs };
}

export function exerciseCount(p: SharedProgram): number {
  return p.items.reduce((n, it) => n + (it.kind === 'exercise' ? 1 : it.exercises.length), 0);
}

/** "Day A" is taken → "Day A (2)", then "Day A (3)"… */
function uniqueName(name: string, taken: Set<string>): string {
  if (!taken.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) {
    const n = `${name} (${i})`;
    if (!taken.has(n.toLowerCase())) return n;
  }
}

/** Adds the programs to a client, all or nothing. Existing programs are never changed. */
export async function importPrograms(clientId: string, programs: SharedProgram[]): Promise<Program[]> {
  return db.transaction('rw', [db.programs, db.exercises, db.supersets], async () => {
    const taken = new Set((await db.programs.where('clientId').equals(clientId).toArray()).map((p) => p.name.toLowerCase()));
    const added: Program[] = [];
    let now = Date.now();
    for (const sp of programs) {
      const name = uniqueName(sp.name, taken);
      taken.add(name.toLowerCase());
      const program: Program = { id: crypto.randomUUID(), clientId, name, createdAt: now, updatedAt: now };
      await db.programs.add(program);
      const exercise = (e: SharedExercise, groupId: string | null, position: number): ProgramExercise => ({
        ...e,
        groupId,
        id: crypto.randomUUID(),
        programId: program.id,
        position,
        createdAt: now,
        updatedAt: now,
      });
      for (const [position, item] of sp.items.entries()) {
        if (item.kind === 'exercise') {
          await db.exercises.add(exercise(item.exercise, null, position));
        } else {
          const sup: Superset = {
            id: crypto.randomUUID(),
            programId: program.id,
            position,
            rounds: item.rounds,
            restSeconds: item.restSeconds,
            createdAt: now,
            updatedAt: now,
          };
          await db.supersets.add(sup);
          await db.exercises.bulkAdd(item.exercises.map((e, j) => exercise(e, sup.id, j)));
        }
      }
      added.push(program);
      now += 1; // keep the programs in the file's order
    }
    return added;
  });
}

/**
 * Hands text to the iPad share sheet (Messages, Mail…). Where sharing isn't
 * available it's copied instead. Returns what happened.
 */
export async function shareText(text: string, title: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (navigator.share) {
    try {
      await navigator.share({ text, title });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}
