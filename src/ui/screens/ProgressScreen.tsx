import { useState } from 'react';
import { useExerciseChart, type ChartMonths } from '../../core';
import { useReturnScroll } from '../hooks';
import { BodyProgress } from './progress/BodyProgress';
import { CalendarCard } from './progress/CalendarCard';
import type { CalendarView } from './progress/CalendarWindow';
import { ExerciseChartCard } from './progress/ExerciseChartCard';
import { ExerciseProgress } from './progress/ExerciseProgress';
import { GoalTiles } from './progress/GoalTiles';
import { PastWorkout } from './progress/PastWorkout';
import { PhotoPage, PhotoProgress } from './progress/PhotoProgress';
import { WorkoutHistory } from './progress/WorkoutHistory';

type Section = 'training' | 'body';

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'training', label: 'Trening' },
  { id: 'body', label: 'Ciało' },
];

/** A page opened here, with what is open on it, so that it is the same after coming back. */
type Page =
  | { kind: 'workout'; id: string; openId: string | null; card: number }
  | { kind: 'exercise'; id: string; months: ChartMonths | null; card: number }
  | { kind: 'past'; planId: string; date: string }
  | { kind: 'photo'; id: string };

const NAMES = { workout: 'Historia treningu', exercise: 'Historia ćwiczenia', past: 'Postępy', photo: 'Postępy' } as const;

/** Postępy: workouts and exercises in one tab, body measurements and photos in the other. */
export function ProgressScreen() {
  const [section, setSection] = useState<Section>('training');
  // Kept here so that coming back from a workout shows the same view.
  const [calendar, setCalendar] = useState<CalendarView | null>(null);
  // Pages opened one from another, e.g. a workout, one of its exercises, another workout with it.
  const [trail, setTrail] = useState<Page[]>([]);
  const chartMonths = useExerciseChart()?.months;

  const page = trail.at(-1);
  const go = (to: Page) => setTrail([...trail, to]);
  const back = () => setTrail(trail.slice(0, -1));
  const change = (to: Page) => setTrail([...trail.slice(0, -1), to]);
  const before = trail.at(-2);
  const backLabel = before ? NAMES[before.kind] : 'Postępy';
  const openWorkout = (id: string) => go({ kind: 'workout', id, openId: null, card: 0 });
  const openExercise = (id: string) => go({ kind: 'exercise', id, months: null, card: 0 });

  // A page opened from further down starts at its top; coming back shows the same place again.
  const name = page ? `${trail.length} ${page.kind} ${page.kind === 'past' ? page.planId : page.id}` : 'start';
  useReturnScroll(name);

  if (page?.kind === 'workout')
    return (
      <WorkoutHistory
        key={name}
        sessionId={page.id}
        backLabel={backLabel}
        onBack={back}
        openId={page.openId}
        onOpen={(openId) => change({ ...page, openId })}
        card={page.card}
        onCard={(card) => change({ ...page, card })}
        onOpenExercise={openExercise}
      />
    );
  if (page?.kind === 'exercise')
    return (
      <ExerciseProgress
        key={name}
        exerciseId={page.id}
        months={page.months ?? chartMonths ?? 3}
        onMonths={(months) => change({ ...page, months })}
        card={page.card}
        onCard={(card) => change({ ...page, card })}
        backLabel={backLabel}
        onBack={back}
        onOpenSession={openWorkout}
      />
    );
  if (page?.kind === 'past') return <PastWorkout planId={page.planId} date={page.date} onDone={back} />;
  if (page?.kind === 'photo') return <PhotoPage photoId={page.id} onBack={back} />;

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
          <CalendarCard view={calendar} onView={setCalendar} onOpenWorkout={openWorkout} onAddWorkout={(planId, date) => go({ kind: 'past', planId, date })} />
          <GoalTiles />
          <ExerciseChartCard onOpen={openExercise} />
        </>
      ) : (
        <>
          <BodyProgress />
          <PhotoProgress onOpen={(id) => go({ kind: 'photo', id })} />
        </>
      )}
    </div>
  );
}
