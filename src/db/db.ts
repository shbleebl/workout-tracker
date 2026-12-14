import Dexie, { type EntityTable } from 'dexie';

// One record per client. Ids are random UUIDs (not 1, 2, 3...) so that
// importing a backup later can never clash with ids already on the iPad.
export interface Client {
  id: string;
  name: string;
  notes: string; // goals, injuries, anything from the paper folder
  archived: 0 | 1; // IndexedDB can't index true/false, so 0/1 is used
  createdAt: number; // milliseconds since 1970 (Date.now())
  updatedAt: number;
}

// A named workout plan for one client, e.g. "Day A". A client can have many.
export interface Program {
  id: string;
  clientId: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export type ExerciseType = 'weight' | 'bodyweight' | 'time' | 'distance';
export type DistanceUnit = 'mi' | 'm';
// How a weight exercise's load is given: pounds, or typed text such as "Red band".
export type WeightMode = 'lb' | 'label';

// One exercise in a program, with its targets. Every exercise keeps all target
// fields, and its type decides which ones are shown. That way switching type
// back and forth while editing doesn't lose numbers.
export interface ProgramExercise {
  id: string;
  programId: string;
  // The superset this exercise belongs to, or null for a regular exercise.
  groupId: string | null;
  // Order, smallest first: within the program for regular exercises (shared
  // with supersets), or within its superset for superset exercises.
  position: number;
  name: string;
  type: ExerciseType;
  sets: number;
  reps: number; // weight and bodyweight
  weightMode: WeightMode; // weight
  weightLb: number; // weight, when weightMode is 'lb'
  weightLabel: string; // weight, when weightMode is 'label', e.g. "Red band"
  seconds: number; // time
  distance: number; // distance
  distanceUnit: DistanceUnit;
  notes: string; // e.g. machine settings: "Seat 4, arms 2"
  restSeconds: number; // default rest after a set; 0 = no default. Unused inside a superset.
  createdAt: number;
  updatedAt: number;
}

// A group of exercises done back to back, then rest, repeated for `rounds`.
// Its exercises point to it with groupId. Their own `sets` is not used.
export interface Superset {
  id: string;
  programId: string;
  position: number; // shares the order with the program's regular exercises
  rounds: number;
  restSeconds: number; // rest after each full round; 0 = no rest
  createdAt: number;
  updatedAt: number;
}

export class WorkoutDB extends Dexie {
  clients!: EntityTable<Client, 'id'>;
  programs!: EntityTable<Program, 'id'>;
  exercises!: EntityTable<ProgramExercise, 'id'>;
  supersets!: EntityTable<Superset, 'id'>;

  constructor(name = 'workout-tracker') {
    super(name);
    // Each build step adds a new version with its tables; Dexie upgrades the
    // database on the iPad automatically and keeps existing data.
    // Only the fields listed here are indexed (fast to look up by).
    this.version(1).stores({
      clients: 'id, name, archived',
    });
    this.version(2).stores({
      programs: 'id, clientId',
      exercises: 'id, programId',
    });
    // Version 3: weight can be typed text (e.g. "Red band"). No new indexes,
    // but exercises saved before this get the new fields filled in.
    this.version(3).upgrade((tx) =>
      tx
        .table('exercises')
        .toCollection()
        .modify((ex) => {
          ex.weightMode ??= 'lb';
          ex.weightLabel ??= '';
        }),
    );
    // Version 4: each exercise has its own notes.
    this.version(4).upgrade((tx) =>
      tx
        .table('exercises')
        .toCollection()
        .modify((ex) => {
          ex.notes ??= '';
        }),
    );
    // Version 5: supersets, and an optional default rest time per exercise.
    this.version(5)
      .stores({ supersets: 'id, programId', exercises: 'id, programId, groupId' })
      .upgrade((tx) =>
        tx
          .table('exercises')
          .toCollection()
          .modify((ex) => {
            ex.groupId ??= null;
            ex.restSeconds ??= 0;
          }),
      );
  }
}

export const db = new WorkoutDB();
