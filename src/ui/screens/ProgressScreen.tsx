import { useState } from 'react';
import type { PeriodChoice } from '../../core';
import { useReturnScroll } from '../hooks';
import { BodyProgress } from './progress/BodyProgress';
import { CalendarCard } from './progress/CalendarCard';
import type { CalendarView } from './progress/CalendarWindow';
import { ExerciseChartCard } from './progress/ExerciseChartCard';
import { ExerciseProgress } from './progress/ExerciseProgress';
import { GoalTiles } from './progress/GoalTiles';
import { PastWorkout } from './progress/PastWorkout';
import { PhotoPage, PhotoProgress } from './progress/PhotoProgress';
import { WorkoutSummary } from './workout/WorkoutSummary';

type Section = 'training' | 'body';

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'training', label: 'Trening' },
  { id: 'body', label: 'Ciało' },
];

/** Postępy: workouts and exercises in one tab, body measurements and photos in the other. */
export function ProgressScreen({
  exerciseId,
  onExerciseChange,
}: {
  /** Opened from elsewhere (e.g. a record on the Trening screen). */
  exerciseId: string | null;
  onExerciseChange: (id: string | null) => void;
}) {
  const [section, setSection] = useState<Section>('training');
  // A workout of a past day being written down; afterwards that day is shown again.
  const [past, setPast] = useState<{ planId: string; date: string } | null>(null);
  // Kept here so that coming back from a workout shows the same view.
  const [calendar, setCalendar] = useState<CalendarView | null>(null);
  const [exerciseChoice, setExerciseChoice] = useState<PeriodChoice>({ range: 'quarter', back: 0 });
  // A workout opened from the calendar or from an exercise's history; closing returns there.
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);

  // A page opened from further down starts at its top; coming back shows the same place again.
  const page = sessionId
    ? `workout ${sessionId}`
    : past
      ? `past ${past.planId}`
      : exerciseId
        ? `exercise ${exerciseId}`
        : photoId
          ? `photo ${photoId}`
          : 'start';
  useReturnScroll(page);

  if (sessionId) return <WorkoutSummary sessionId={sessionId} fromHistory onClose={() => setSessionId(null)} />;
  if (past) return <PastWorkout planId={past.planId} date={past.date} onDone={() => setPast(null)} />;
  if (exerciseId)
    return (
      <ExerciseProgress
        exerciseId={exerciseId}
        choice={exerciseChoice}
        onChoice={setExerciseChoice}
        onBack={() => onExerciseChange(null)}
        onOpenSession={setSessionId}
      />
    );
  if (photoId) return <PhotoPage photoId={photoId} onBack={() => setPhotoId(null)} />;

  return (
    <div className="progress">
      <div className="kinds" role="tablist" aria-label="Postępy">
        {SECTIONS.map((s) => (
          <button key={s.id} role="tab" aria-selected={section === s.id} onClick={() => setSection(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      {section === 'training' ? (
        <>
          <CalendarCard view={calendar} onView={setCalendar} onOpenWorkout={setSessionId} onAddWorkout={(planId, date) => setPast({ planId, date })} />
          <GoalTiles />
          <ExerciseChartCard onOpen={onExerciseChange} />
        </>
      ) : (
        <>
          <BodyProgress />
          <PhotoProgress onOpen={setPhotoId} />
        </>
      )}
    </div>
  );
}
