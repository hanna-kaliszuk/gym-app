import { useLayoutEffect, useState, type HTMLAttributes, type ReactNode } from 'react';
import {
  archiveExercise,
  deleteExercise,
  formatNumber,
  parseNumber,
  saveExercise,
  useExerciseUsage,
  type Exercise,
  type ExerciseInput,
  type ExerciseType,
} from '../../../core';
import { BackLink, CheckIcon } from '../../components';
import { useTitle } from '../../title';
import { ArchiveExercise, DeleteExercise } from './ExerciseWindows';

export const TYPE_LABEL: Record<ExerciseType, string> = {
  weight: 'Ciężar i powtórzenia',
  assisted: 'Wspomaganie i powtórzenia',
  bodyweight: 'Powtórzenia',
  time: 'Czas',
};
/** In the order in which they are listed. */
export const TYPES = Object.keys(TYPE_LABEL) as ExerciseType[];

type Field = keyof ExerciseInput;

/** Limits a new exercise starts with: repetitions, or seconds. */
const startLimits = (type: ExerciseType): [string, string] => (type === 'time' ? ['30', '45'] : ['8', '12']);

/** A page of one exercise, new or existing. A new one can be added to any plans right away (spec §4). */
export function ExerciseForm({
  exercise,
  presetPlanId,
  backLabel,
  onDone,
  onCancel,
}: {
  exercise?: Exercise;
  presetPlanId?: string;
  backLabel?: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const isNew = !exercise;
  const [name, setName] = useState(exercise?.name ?? '');
  const [type, setType] = useState<ExerciseType>(exercise?.type ?? 'weight');
  const [unilateral, setUnilateral] = useState(exercise?.unilateral ?? false);
  const [lower, setLower] = useState(exercise ? String(exercise.lower) : startLimits('weight')[0]);
  const [upper, setUpper] = useState(exercise ? String(exercise.upper) : startLimits('weight')[1]);
  const [increment, setIncrement] = useState(exercise ? formatNumber(exercise.increment) : '2,5');
  const [startLoad, setStartLoad] = useState(exercise?.startLoad !== undefined ? formatNumber(exercise.startLoad) : '');
  const [planIds, setPlanIds] = useState<string[]>(presetPlanId ? [presetPlanId] : []);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState<'archive' | 'delete' | null>(null);
  const usage = useExerciseUsage(exercise?.id);
  useTitle(exercise?.name ?? 'Nowe ćwiczenie');
  useLayoutEffect(() => window.scrollTo(0, 0), []);

  const plans = [...(usage?.plans ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'pl', { numeric: true }));
  const unit = type === 'time' ? 's' : 'powt.';

  function chooseType(next: ExerciseType) {
    setType(next);
    // Limits not touched yet follow the type: 8–12 seconds would make no sense.
    const [low, high] = startLimits(type);
    if (isNew && lower === low && upper === high) {
      setLower(startLimits(next)[0]);
      setUpper(startLimits(next)[1]);
    }
  }

  async function save() {
    setFailure(null);
    setSaving(true); // a double tap must not add it twice
    const input: ExerciseInput = {
      name,
      type,
      unilateral,
      lower: parseNumber(lower) ?? NaN,
      upper: parseNumber(upper) ?? NaN,
      increment: parseNumber(increment) ?? NaN,
      ...(startLoad.trim() === '' ? {} : { startLoad: parseNumber(startLoad) ?? NaN }),
    };
    try {
      const errs = await saveExercise(input, exercise ? { id: exercise.id } : { addToPlanIds: planIds });
      setErrors(errs);
      if (Object.keys(errs).length === 0) return onDone();
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Nie udało się zapisać');
    }
    setSaving(false);
  }

  async function leave(action: Promise<void>, failed: string) {
    setAsking(null);
    try {
      await action;
      onDone();
    } catch {
      setFailure(failed);
    }
  }

  const field = (f: Field, label: string, value: string, onChange: (v: string) => void, more: Omit<FieldRowProps, 'label' | 'value' | 'onChange'> = {}) => (
    <FieldRow label={label} value={value} onChange={onChange} invalid={!!errors[f]} {...more} />
  );
  const errorsOf = (...fields: Field[]) =>
    fields.map(
      (f) =>
        errors[f] && (
          <p key={f} className="error small" role="alert">
            {errors[f]}
          </p>
        ),
    );

  return (
    <div className="exercise-form">
      <BackLink onClick={onCancel} label={backLabel} />
      <div className="surface-fields">{field('name', 'Nazwa', name, setName, { placeholder: 'po angielsku', autoCapitalize: 'sentences' })}</div>
      {errorsOf('name')}

      <h2 className="list-title">Typ</h2>
      <ul className="list surface-list" role="radiogroup" aria-label="Typ">
        {TYPES.map((t) => (
          <li key={t} className="tap-row" role="none">
            <button role="radio" aria-checked={type === t} onClick={() => chooseType(t)}>
              <span className="radio-mark" aria-hidden="true" />
              <span className="activity-name">{TYPE_LABEL[t]}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="kinds" role="radiogroup" aria-label="Strony">
        <Side chosen={!unilateral} onClick={() => setUnilateral(false)}>
          Obustronne
        </Side>
        <Side chosen={unilateral} onClick={() => setUnilateral(true)}>
          Jednostronne
        </Side>
      </div>
      {unilateral && <p className="muted form-note">Każda seria to jedna strona.</p>}

      <h2 className="list-title">Cele</h2>
      <div className="surface-fields">
        {field('lower', 'Dolny limit', lower, setLower, { unit, inputMode: 'numeric' })}
        {field('upper', 'Górny limit', upper, setUpper, { unit, inputMode: 'numeric' })}
        {field('increment', 'Skok', increment, setIncrement, { unit: 'kg', inputMode: 'decimal' })}
        {field('startLoad', type === 'assisted' ? 'Na start' : 'Ciężar startowy', startLoad, setStartLoad, {
          unit: 'kg',
          inputMode: 'decimal',
          placeholder: 'opcjonalnie',
        })}
      </div>
      {errorsOf('lower', 'upper', 'increment', 'startLoad')}

      {exercise && usage && (
        <>
          <h2 className="list-title">W planach</h2>
          <div className="surface-card">
            <p>
              {plans
                .filter((p) => p.items.some((i) => i.exerciseId === exercise.id))
                .map((p) => p.name)
                .join(', ') || 'Nie ma go w żadnym planie.'}
            </p>
          </div>
        </>
      )}
      {isNew && plans.length > 0 && (
        <>
          <h2 className="list-title">Dodaj do planów</h2>
          <ul className="list surface-list">
            {plans.map((p) => {
              const on = planIds.includes(p.id);
              return (
                <li key={p.id} className="tap-row">
                  <button aria-pressed={on} onClick={() => setPlanIds(on ? planIds.filter((x) => x !== p.id) : [...planIds, p.id])}>
                    <span className="activity-mark" aria-hidden="true">
                      <span>
                        <CheckIcon />
                      </span>
                    </span>
                    <span className="activity-name">{p.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {failure && (
        <p className="error small" role="alert">
          {failure}
        </p>
      )}
      <button className="btn action" disabled={saving} onClick={() => void save()}>
        {isNew ? 'Dodaj ćwiczenie' : 'Zapisz'}
      </button>
      {exercise && (
        <>
          <button className="btn quiet" onClick={() => setAsking('archive')}>
            Archiwizuj ćwiczenie
          </button>
          <button className="btn quiet danger-text" onClick={() => setAsking('delete')}>
            Usuń ćwiczenie
          </button>
        </>
      )}
      {exercise && asking === 'archive' && (
        <ArchiveExercise
          exercise={exercise}
          onArchive={() => void leave(archiveExercise(exercise.id), 'Nie udało się zarchiwizować. Spróbuj jeszcze raz.')}
          onClose={() => setAsking(null)}
        />
      )}
      {exercise && asking === 'delete' && (
        <DeleteExercise
          exercise={exercise}
          onDelete={() => void leave(deleteExercise(exercise.id), 'Nie udało się usunąć. Spróbuj jeszcze raz.')}
          onClose={() => setAsking(null)}
        />
      )}
    </div>
  );
}

interface FieldRowProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  unit?: string;
  placeholder?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
  autoCapitalize?: string;
  invalid?: boolean;
}

/** One row of a card of fields: name, what is typed, unit. */
function FieldRow({ label, value, onChange, unit, invalid, ...input }: FieldRowProps) {
  return (
    <label>
      <span>{label}</span>
      <input
        {...input}
        aria-label={unit ? `${label} (${unit})` : label}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {unit && <span className="unit">{unit}</span>}
    </label>
  );
}

function Side({ chosen, onClick, children }: { chosen: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button role="radio" aria-checked={chosen} onClick={onClick}>
      {children}
    </button>
  );
}
