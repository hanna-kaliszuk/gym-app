import Dexie, { type EntityTable } from 'dexie';
import { bodyToV3, planToV2 } from './migrations';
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
import { T } from '../texts';

export const DB_NAME = 'gym-app';

/** Built-in body metrics, created on first launch (not user data). */
export const BUILTIN_METRICS: Omit<Metric, 'archived'>[] = [
  { id: 'weight', name: T.metrics.weight, unit: 'kg', builtin: true, order: 0 },
  { id: 'waist', name: T.metrics.waist, unit: 'cm', builtin: true, order: 1 },
  { id: 'hips', name: T.metrics.hips, unit: 'cm', builtin: true, order: 2 },
  { id: 'thigh', name: T.metrics.thigh, unit: 'cm', builtin: true, order: 3 },
  // Was „Ramię” before version 3; the id stayed, so its values did too.
  { id: 'arm', name: T.metrics.arm, unit: 'cm', builtin: true, order: 4 },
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

    // A plan can have several days.
    this.version(2)
      .stores({ plans: 'id' })
      .upgrade((tx) => tx.table('plans').toCollection().modify(planToV2));

    // „Ramię” became „Biceps”; „Klatka” is gone, with its values.
    this.version(3)
      .stores({})
      .upgrade(async (tx) => {
        const [metrics, measurements] = [tx.table('metrics'), tx.table('measurements')];
        const body = bodyToV3(await metrics.toArray(), await measurements.toArray());
        await metrics.clear();
        await metrics.bulkAdd(body.metrics);
        await measurements.clear();
        await measurements.bulkAdd(body.measurements);
      });

    this.on('populate', (tx) => {
      tx.table('metrics').bulkAdd(BUILTIN_METRICS.map((m) => ({ ...m, archived: false })));
    });
  }
}

export const db = new GymDB();

/**
 * Random UUID v4. `crypto.randomUUID` exists only in secure contexts (https/localhost);
 * on plain http (e.g. testing over the local network) fall back to getRandomValues.
 */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Ask the browser not to evict our data. Safe to call on every launch. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}
