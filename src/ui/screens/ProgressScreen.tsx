import { useLayoutEffect, useRef, useState } from 'react';
import { BodyProgress } from './progress/BodyProgress';
import { ExerciseProgress, ExerciseProgressList } from './progress/ExerciseProgress';
import { Overview, WorkoutList } from './progress/Overview';
import { PhotoProgress } from './progress/PhotoProgress';
import { WorkoutSummary } from './workout/WorkoutSummary';
import type { PeriodChoice } from '../periods';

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
  onStart,
}: {
  /** Opened from elsewhere (e.g. a record on the Trening screen). */
  exerciseId: string | null;
  onExerciseChange: (id: string | null) => void;
  /** Goes to the Trening tab. */
  onStart: () => void;
}) {
  const [section, setSection] = useState<Section>('overview');
  // Kept here so that coming back from a workout shows the same view.
  const [choice, setChoice] = useState<PeriodChoice>({ range: 'quarter', back: 0 });
  const [exerciseChoice, setExerciseChoice] = useState<PeriodChoice>({ range: 'quarter', back: 0 });
  const [listOpen, setListOpen] = useState(false);
  // A workout opened from the list or from an exercise's history; closing returns there.
  const [sessionId, setSessionId] = useState<string | null>(null);

  const listScroll = useRef(0);
  // A workout or an exercise opened from further down the page starts at its top.
  useLayoutEffect(() => {
    if (sessionId || exerciseId) window.scrollTo(0, 0);
  }, [sessionId, exerciseId]);

  if (sessionId) return <WorkoutSummary sessionId={sessionId} fromHistory onClose={() => setSessionId(null)} />;
  if (exerciseId)
    return (
      <ExerciseProgress
        exerciseId={exerciseId}
        choice={exerciseChoice}
        onChoice={setExerciseChoice}
        onBack={() => {
          setSection('exercises'); // "‹ Ćwiczenia" leads to the exercise list
          onExerciseChange(null);
        }}
        onOpenSession={setSessionId}
      />
    );

  if (listOpen)
    return (
      <WorkoutList
        choice={choice}
        scroll={listScroll.current}
        onBack={() => setListOpen(false)}
        onOpenSession={(id) => {
          listScroll.current = window.scrollY;
          setSessionId(id);
        }}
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
          choice={choice}
          onChoice={setChoice}
          onOpenList={() => {
            listScroll.current = 0;
            setListOpen(true);
          }}
          onOpenSession={setSessionId}
          onOpenExercise={onExerciseChange}
          onStart={onStart}
        />
      )}
      {section === 'exercises' && <ExerciseProgressList onOpen={onExerciseChange} />}
      {section === 'body' && <BodyProgress />}
      {section === 'photos' && <PhotoProgress />}
    </>
  );
}
