import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import * as past from '../db/pastWorkout';

export type { PastExercise, PastResult, PastWorkoutDraft, PastWorkoutInput } from '../db/pastWorkout';

/** What to start from when a workout of `date` is written down. `undefined` while loading, `null` without the plan. */
export function usePastWorkoutDraft(planId: string, date: string): past.PastWorkoutDraft | null | undefined {
  return useLiveQuery(() => past.pastWorkoutDraft(db, planId, date), [planId, date]);
}

/** Saves a workout of today or an earlier day. Throws with a Polish message; then nothing is saved. */
export async function savePastWorkout(input: past.PastWorkoutInput): Promise<void> {
  await past.savePastWorkout(db, input, Date.now());
}
