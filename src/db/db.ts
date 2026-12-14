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

export class WorkoutDB extends Dexie {
  clients!: EntityTable<Client, 'id'>;

  constructor(name = 'workout-tracker') {
    super(name);
    // Version 1. Each later build step adds a new version with its tables;
    // Dexie upgrades the database on the iPad automatically, keeping data.
    // Only the fields listed here are indexed (searchable/sortable fast).
    this.version(1).stores({
      clients: 'id, name, archived',
    });
  }
}

export const db = new WorkoutDB();
