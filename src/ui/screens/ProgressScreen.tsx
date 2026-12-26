import { useState } from 'react';
import { BodyProgress } from './progress/BodyProgress';
import { ExerciseProgress, ExerciseProgressList } from './progress/ExerciseProgress';
import { Overview } from './progress/Overview';
import { PhotoProgress } from './progress/PhotoProgress';
import { WorkoutSummary } from './workout/WorkoutSummary';
import type { Range } from '../periods';

type Section = 'overview' | 'exercises' | 'body' | 'photos';

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'overview', label: 'Przegląd' },
  { id: 'exercises', label: 'Ćwiczenia' },
  { id: 'body', label: 'Ciało' },
  { id: 'photos', label: 'Zdjęcia' },
];

/**
 * Postępy (spec §4): summary with all workouts, exercise charts/history/records, body measurements,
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
  const [section, setSection] = useState<Section>('overview');
  // Kept here so that coming back from a workout shows the same view.
  const [range, setRange] = useState<Range>('quarter');
  const [exerciseRange, setExerciseRange] = useState<Range>('quarter');
  const [listOpen, setListOpen] = useState(false);
  // A workout opened from the list or from an exercise's history; closing returns there.
  const [sessionId, setSessionId] = useState<string | null>(null);

  if (sessionId) return <WorkoutSummary sessionId={sessionId} fromHistory onClose={() => setSessionId(null)} />;
  if (exerciseId)
    return (
      <ExerciseProgress
        exerciseId={exerciseId}
        range={exerciseRange}
        onRange={setExerciseRange}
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
      {section === 'overview' && (
        <Overview
          range={range}
          onRange={setRange}
          listOpen={listOpen}
          onListOpen={setListOpen}
          onOpenSession={setSessionId}
          onOpenExercise={onExerciseChange}
        />
      )}
      {section === 'exercises' && <ExerciseProgressList onOpen={onExerciseChange} />}
      {section === 'body' && <BodyProgress />}
      {section === 'photos' && <PhotoProgress />}
    </>
  );
}
