import { useState } from 'react';
import { BodyProgress } from './progress/BodyProgress';
import { ExerciseProgress, ExerciseProgressList } from './progress/ExerciseProgress';
import { PhotoProgress } from './progress/PhotoProgress';

type Section = 'exercises' | 'body' | 'photos';

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'exercises', label: 'Ćwiczenia' },
  { id: 'body', label: 'Ciało' },
  { id: 'photos', label: 'Zdjęcia' },
];

/** Postępy (spec §4): exercise charts/history/records, body measurements, progress photos. */
export function ProgressScreen({
  exerciseId,
  onExerciseChange,
}: {
  /** Opened from elsewhere (e.g. a record on the Trening screen). */
  exerciseId: string | null;
  onExerciseChange: (id: string | null) => void;
}) {
  const [section, setSection] = useState<Section>('exercises');

  if (exerciseId) return <ExerciseProgress exerciseId={exerciseId} onBack={() => onExerciseChange(null)} />;

  return (
    <>
      <div className="segmented three" role="tablist">
        {SECTIONS.map((s) => (
          <button key={s.id} role="tab" aria-selected={section === s.id} onClick={() => setSection(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      {section === 'exercises' && <ExerciseProgressList onOpen={onExerciseChange} />}
      {section === 'body' && <BodyProgress />}
      {section === 'photos' && <PhotoProgress />}
    </>
  );
}
