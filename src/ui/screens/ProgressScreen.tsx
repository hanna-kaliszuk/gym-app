import { useState } from 'react';
import { useExerciseChart } from '../../core';
import { useReturnScroll } from '../hooks';
import { CalendarCard } from './progress/CalendarCard';
import type { CalendarView } from './progress/CalendarWindow';
import { ExerciseChartCard } from './progress/ExerciseChartCard';
import { GoalProgress } from './progress/GoalProgress';
import { GoalTiles } from './progress/GoalTiles';
import { MeasureWindow } from './progress/MeasureWindow';
import { Measurements, type MeasurementsView } from './progress/Measurements';
import { HistoryPages, historyPageName, type HistoryPage } from './progress/HistoryPages';
import { PastWorkout } from './progress/PastWorkout';
import { Photos, type PhotosView } from './progress/Photos';
import { T } from '../texts';

export type ProgressSection = 'training' | 'goal' | 'measurements' | 'photos';

const SECTIONS: { id: ProgressSection; label: string }[] = [
  { id: 'training', label: T.progress.training },
  { id: 'goal', label: T.progress.goal },
  { id: 'measurements', label: T.progress.measurements },
  { id: 'photos', label: T.progress.photos },
];

/** A workout added to a past day. */
type PastDay = { planId: string; date: string };

/** Postępy: workouts and exercises, the goal of the body, its measurements and photos. `first`: the tab it opens on. */
export function ProgressScreen({ first = 'training', onSetGoal }: { first?: ProgressSection; onSetGoal: () => void }) {
  const [section, setSection] = useState(first);
  // Kept here so that coming back from a workout shows the same view.
  const [calendar, setCalendar] = useState<CalendarView | null>(null);
  const [measured, setMeasured] = useState<MeasurementsView>({});
  const [photos, setPhotos] = useState<PhotosView>({ pose: 'front', chosen: null });
  const [measuring, setMeasuring] = useState(false);
  const [trail, setTrail] = useState<HistoryPage[]>([]);
  const [page, setPage] = useState<PastDay | null>(null);
  const chartMonths = useExerciseChart()?.months;
  const openWorkout = (id: string) => setTrail([{ kind: 'workout', id, openId: null, card: 0 }]);
  const openExercise = (id: string) => setTrail([{ kind: 'exercise', id, months: null, card: 0 }]);

  // A page opened from further down starts at its top; coming back shows the same place again.
  useReturnScroll(trail.length > 0 ? historyPageName(trail) : page ? `past ${page.planId}` : 'start');

  if (trail.length > 0) return <HistoryPages trail={trail} onTrail={setTrail} months={chartMonths ?? 3} backLabel={T.progress.title} />;
  if (page) return <PastWorkout planId={page.planId} date={page.date} onDone={() => setPage(null)} />;

  return (
    <div className="progress">
      <div className="kinds" role="tablist" aria-label={T.progress.title}>
        {SECTIONS.map((s) => (
          <button key={s.id} role="tab" aria-selected={section === s.id} onClick={() => setSection(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      {section === 'training' ? (
        <>
          <CalendarCard view={calendar} onView={setCalendar} onOpenWorkout={openWorkout} onAddWorkout={(planId, date) => setPage({ planId, date })} />
          <GoalTiles />
          <ExerciseChartCard onOpen={openExercise} />
        </>
      ) : section === 'goal' ? (
        <>
          <GoalProgress onSetGoal={onSetGoal} onMeasure={() => setMeasuring(true)} />
          {measuring && <MeasureWindow onClose={() => setMeasuring(false)} />}
        </>
      ) : section === 'measurements' ? (
        <Measurements view={measured} onView={setMeasured} />
      ) : (
        <Photos view={photos} onView={setPhotos} />
      )}
    </div>
  );
}
