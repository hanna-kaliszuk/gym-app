import { useState } from 'react';
import { BodyProgress } from './progress/BodyProgress';
import { ExerciseProgress, ExerciseProgressList } from './progress/ExerciseProgress';
import { PhotoProgress } from './progress/PhotoProgress';
import { WorkoutHistory } from './progress/WorkoutHistory';
import { WorkoutSummary } from './workout/WorkoutSummary';

type Section = 'workouts' | 'exercises' | 'body' | 'photos';

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'workouts', label: 'Treningi' },
  { id: 'exercises', label: 'Ćwiczenia' },
  { id: 'body', label: 'Ciało' },
  { id: 'photos', label: 'Zdjęcia' },
];

/**
 * Postępy (spec §4): workout history, exercise charts/history/records, body measurements,
 * progress photos.
 */
export function ProgressScreen({
  exerciseId,
  onExerciseChange,
}: {
  /** Opened from elsewhere (e.g. a record on the Trening screen). */
  exerciseId: string | null;
  onExerciseChange: (id: string | null) => void;
}) {
  const [section, setSection] = useState<Section>('workouts');
  // A workout opened from the list or from an exercise's history; closing returns there.
  const [sessionId, setSessionId] = useState<string | null>(null);

  if (sessionId) return <WorkoutSummary sessionId={sessionId} fromHistory onClose={() => setSessionId(null)} />;
  if (exerciseId)
    return (
      <ExerciseProgress
        exerciseId={exerciseId}
        onBack={() => {
          setSection('exercises'); // "‹ Ćwiczenia" leads to the exercise list
          onExerciseChange(null);
        }}
        onOpenSession={setSessionId}
      />
    );

  return (
    <>
      <div className="segmented four" role="tablist">
        {SECTIONS.map((s) => (
          <button key={s.id} role="tab" aria-selected={section === s.id} onClick={() => setSection(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      {section === 'workouts' && <WorkoutHistory onOpen={setSessionId} />}
      {section === 'exercises' && <ExerciseProgressList onOpen={onExerciseChange} />}
      {section === 'body' && <BodyProgress />}
      {section === 'photos' && <PhotoProgress />}
    </>
  );
}
