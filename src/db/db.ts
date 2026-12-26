import Dexie, { type EntityTable } from 'dexie';
import type {
  Activity,
  ActivityCheck,
  Exercise,
  Measurement,
  Metric,
  Photo,
  Plan,
  Session,
  SetLog,
  Setting,
} from './types';

export const DB_NAME = 'gym-app';

/** Built-in body metrics, created on first launch (not user data). */
export const BUILTIN_METRICS: Omit<Metric, 'archived'>[] = [
  { id: 'weight', name: 'Waga ciała', unit: 'kg', builtin: true, order: 0 },
  { id: 'waist', name: 'Talia', unit: 'cm', builtin: true, order: 1 },
  { id: 'hips', name: 'Biodra', unit: 'cm', builtin: true, order: 2 },
  { id: 'thigh', name: 'Udo', unit: 'cm', builtin: true, order: 3 },
  { id: 'arm', name: 'Ramię', unit: 'cm', builtin: true, order: 4 },
  { id: 'chest', name: 'Klatka', unit: 'cm', builtin: true, order: 5 },
];

export class GymDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>;
  plans!: EntityTable<Plan, 'id'>;
  sessions!: EntityTable<Session, 'id'>;
  sets!: EntityTable<SetLog, 'id'>;
  activities!: EntityTable<Activity, 'id'>;
  activityChecks!: Dexie.Table<ActivityCheck, [string, string]>;
  metrics!: EntityTable<Metric, 'id'>;
  measurements!: EntityTable<Measurement, 'id'>;
  photos!: EntityTable<Photo, 'id'>;
  settings!: EntityTable<Setting, 'key'>;

  constructor(name = DB_NAME) {
    super(name);

    /*
     * Schema history. NEVER edit a published version — add a new
     * `this.version(n + 1).stores({...}).upgrade(tx => ...)` instead,
     * so app updates migrate existing data rather than wiping it.
     */
    this.version(1).stores({
      exercises: 'id, name, archived',
      plans: 'id, weekday',
      sessions: 'id, status, startedAt, planId',
      sets: 'id, sessionId, [exerciseId+endedAt]',
      activities: 'id',
      activityChecks: '[activityId+date], date',
      metrics: 'id',
      measurements: 'id, [metricId+date]',
      photos: 'id, date, [pose+date]',
      settings: 'key',
    });

    this.on('populate', (tx) => {
      tx.table('metrics').bulkAdd(BUILTIN_METRICS.map((m) => ({ ...m, archived: false })));
    });
  }
}

export const db = new GymDB();

export function newId(): string {
  return crypto.randomUUID();
}

/** Ask the browser not to evict our data. Safe to call on every launch. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}
