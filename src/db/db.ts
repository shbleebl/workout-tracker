import Dexie, { type EntityTable } from 'dexie';

// One record per client. Ids are random UUIDs (not 1, 2, 3...) so that
// importing a backup later can never clash with ids already on the iPad.
export interface Client {
  id: string;
  name: string;
  notes: string; // goals, injuries, anything from the paper folder
  /** On the monthly leaderboard. Missing = no: everyone starts off it. */
  onLeaderboard?: boolean;
  /** Shown on the leaderboard instead of "Alex S." */
  nickname?: string;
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
/** The values for one set. */
export interface SetTarget {
  reps: number;
  weightLb: number;
  weightLabel: string;
  seconds: number;
  distance: number;
}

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
  /** Different values per set, from an imported program. Used until the exercise has been logged here. */
  setTargets?: SetTarget[];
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

// ---- Sessions ----
// A session copies what it needs from the program when it starts, so editing
// or deleting the program later never changes a logged session.

/** One set as logged. Which fields matter depends on the exercise type. */
export interface SetLog {
  reps: number;
  weightLb: number;
  weightLabel: string;
  seconds: number;
  distance: number;
  done: boolean;
}

/** One exercise in a session, with its sets (or rounds, in a superset). */
export interface SessionEntry {
  exerciseId: string; // the program exercise it came from (used for pre-fill and history)
  name: string;
  type: ExerciseType;
  weightMode: WeightMode;
  distanceUnit: DistanceUnit;
  notes: string;
  restSeconds: number;
  groupId: string | null; // superset id; entries of one superset are next to each other
  sets: SetLog[];
}

export interface SessionSuperset {
  id: string;
  restSeconds: number;
  /** Rounds to use while it has no exercises yet (otherwise its exercises' set count). */
  rounds?: number;
}

export interface Session {
  id: string;
  clientId: string;
  programId: string;
  programName: string;
  startedAt: number;
  finishedAt: number | null; // null while in progress
  notes: string;
  /**
   * Whether the notes show as an alert for this client: true once finished with
   * notes, false when deleted or kept. Missing = not decided yet (in progress,
   * no notes, or finished before alerts existed).
   */
  noteAlert?: boolean;
  /** To-do items typed during the session, one per line. Added to the To Do list on finish. */
  todoText: string;
  entries: SessionEntry[];
  supersets: SessionSuperset[];
  /** Set when this person trained in a group: every member's session shares it. */
  groupSessionId: string | null;
  /** The group's name at the time, e.g. "Weekend group"; '' when not in a group. */
  groupName: string;
  /** Order of this person in the group's name strip. */
  groupPosition: number;
  createdAt: number;
  updatedAt: number;
}

export type HomeworkKind = 'exercise' | 'cardio' | 'food' | 'other';

/** Something a client does on their own, on one day or repeating on set weekdays. */
export interface Homework {
  id: string;
  clientId: string;
  kind: HomeworkKind;
  title: string;
  details: string;
  startDate: string; // "YYYY-MM-DD"; the only day when it doesn't repeat
  endDate: string | null; // last day it repeats, or null for no end
  weekdays: number[]; // 0 = Sunday; empty = doesn't repeat
  /** Done without being assigned. Never counts as part of the plan. */
  extra: boolean;
  doneDates: string[]; // the days it was ticked off
  createdAt: number;
  updatedAt: number;
}

/** An item on the To Do tab, created from a session's to-do box when it finishes. */
export interface Todo {
  id: string;
  text: string;
  clientId: string | null;
  sessionId: string | null;
  done: 0 | 1; // 0/1 so it can be indexed
  createdAt: number;
  doneAt: number | null;
}

/**
 * One row on the Today (or Tomorrow) list: a single client, or a group of
 * clients training together (name set, several clientIds).
 */
export interface DayClient {
  id: string;
  /** Local date, "YYYY-MM-DD". */
  date: string;
  /** Who is in this row. One id for a single client. */
  clientIds: string[];
  /** Group name, e.g. "Weekend group"; '' for a single client. */
  name: string;
  /** The saved group it was added from, if any (editing the day doesn't change the saved group). */
  groupId: string | null;
  position: number;
  /** Planned times, "HH:MM" (24-hour), or '' if not set. */
  start: string;
  end: string;
  createdAt: number;
}

/** A client photo. Stored on the device only, never uploaded. */
export interface Photo {
  id: string;
  clientId: string;
  /** The photo's date, "YYYY-MM-DD" (defaults to the day it was added; can be changed). */
  date: string;
  note: string;
  /** JPEG, longest side about 1600 px. */
  blob: Blob;
  /** Small JPEG (about 400 px) for the grid, so it loads quickly. */
  thumb: Blob;
  width: number;
  height: number;
  createdAt: number;
}

/** A saved group of clients who train together, e.g. "Weekend group". */
export interface ClientGroup {
  id: string;
  name: string;
  clientIds: string[];
  createdAt: number;
  updatedAt: number;
}

export class WorkoutDB extends Dexie {
  clients!: EntityTable<Client, 'id'>;
  programs!: EntityTable<Program, 'id'>;
  exercises!: EntityTable<ProgramExercise, 'id'>;
  supersets!: EntityTable<Superset, 'id'>;
  sessions!: EntityTable<Session, 'id'>;
  todos!: EntityTable<Todo, 'id'>;
  dayClients!: EntityTable<DayClient, 'id'>;
  photos!: EntityTable<Photo, 'id'>;
  groups!: EntityTable<ClientGroup, 'id'>;
  homework!: EntityTable<Homework, 'id'>;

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
    // Version 6: logged sessions.
    this.version(6).stores({ sessions: 'id, clientId, programId, startedAt' });
    // Version 7: to-do list, and a to-do box on each session.
    this.version(7)
      .stores({ todos: 'id, done, createdAt' })
      .upgrade((tx) =>
        tx
          .table('sessions')
          .toCollection()
          .modify((s) => {
            s.todoText ??= '';
          }),
      );
    this.version(8).stores({ dayClients: 'id, date, clientId' });
    this.version(9).stores({ photos: 'id, clientId, date' });
    // v10: Today rows can hold a group; saved groups.
    this.version(10)
      .stores({ dayClients: 'id, date, *clientIds', groups: 'id, name' })
      .upgrade((tx) =>
        tx
          .table('dayClients')
          .toCollection()
          .modify((d) => {
            d.clientIds ??= d.clientId ? [d.clientId] : [];
            d.name ??= '';
            d.groupId ??= null;
            delete d.clientId;
          }),
      );
    // v11: group sessions (each person's session links to the group's).
    this.version(11)
      .stores({ sessions: 'id, clientId, programId, startedAt, groupSessionId' })
      .upgrade((tx) =>
        tx
          .table('sessions')
          .toCollection()
          .modify((s) => {
            s.groupSessionId ??= null;
            s.groupName ??= '';
            s.groupPosition ??= 0;
          }),
      );
    // v12: homework on each client's calendar.
    this.version(12).stores({ homework: 'id, clientId' });
  }
}

export const db = new WorkoutDB();
