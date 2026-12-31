import { useLayoutEffect, useState, type ComponentProps, type ReactNode } from 'react';
import {
  formatNumber,
  newExerciseValues,
  parseNumber,
  saveExercise,
  useExerciseUsage,
  type ExerciseInput,
  type ExerciseType,
} from '../../../core';
import { BackLink, CheckIcon, TextField } from '../../components';
import { useTitle } from '../../title';

export const TYPE_LABEL: Record<ExerciseType, string> = {
  weight: 'Ciężar i powtórzenia',
  assisted: 'Wspomaganie i powtórzenia',
  bodyweight: 'Powtórzenia',
  time: 'Czas',
};
/** In the order in which they are listed. */
export const TYPES = Object.keys(TYPE_LABEL) as ExerciseType[];

type Field = keyof ExerciseInput;

/** What the fields of a new exercise start with, as text. */
function startTexts(type: ExerciseType) {
  const { lower, upper, increment } = newExerciseValues(type);
  return { lower: formatNumber(lower), upper: formatNumber(upper), increment: formatNumber(increment) };
}

/** A new exercise; it can be added to any plans right away (spec §4). An existing one has its own page (ExercisePage). */
export function ExerciseForm({
  name: firstName = '',
  forPlan = false,
  backLabel,
  onDone,
  onCancel,
}: {
  /** Typed in already, in the search. */
  name?: string;
  /** Opened while choosing exercises for a plan: it goes to that one, so there is no list of plans. */
  forPlan?: boolean;
  backLabel?: string;
  onDone: (id: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(firstName);
  const [type, setType] = useState<ExerciseType>('weight');
  const [unilateral, setUnilateral] = useState(false);
  const [lower, setLower] = useState(startTexts('weight').lower);
  const [upper, setUpper] = useState(startTexts('weight').upper);
  const [increment, setIncrement] = useState(startTexts('weight').increment);
  const [startLoad, setStartLoad] = useState('');
  const [planIds, setPlanIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const usage = useExerciseUsage(undefined);
  useTitle('Nowe ćwiczenie');
  useLayoutEffect(() => window.scrollTo(0, 0), []);

  const plans = [...(usage?.plans ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'pl', { numeric: true }));
  const unit = type === 'time' ? 's' : 'powt.';

  function chooseType(next: ExerciseType) {
    setType(next);
    // Limits not touched yet follow the type: 8–12 seconds would make no sense.
    const before = startTexts(type);
    if (lower === before.lower && upper === before.upper) {
      setLower(startTexts(next).lower);
      setUpper(startTexts(next).upper);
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
      const { id, errors: errs } = await saveExercise(input, { addToPlanIds: planIds });
      setErrors(errs);
      if (id) return onDone(id);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Nie udało się zapisać');
    }
    setSaving(false);
  }

  const field = (f: Field, label: string, value: string, onChange: (v: string) => void, more: Partial<ComponentProps<typeof TextField>> = {}) => (
    <TextField label={label} value={value} onChange={(e) => onChange(e.target.value)} invalid={!!errors[f]} {...more} />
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
      {field('name', 'Nazwa', name, setName, { placeholder: 'po angielsku', autoCapitalize: 'sentences' })}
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
      <div className="two">
        {field('lower', 'Dolny limit', lower, setLower, { unit, inputMode: 'numeric' })}
        {field('upper', 'Górny limit', upper, setUpper, { unit, inputMode: 'numeric' })}
      </div>
      <div className="two">
        {field('increment', 'Skok', increment, setIncrement, { unit: 'kg', inputMode: 'decimal' })}
        {field('startLoad', type === 'assisted' ? 'Na start' : 'Ciężar startowy', startLoad, setStartLoad, {
          unit: 'kg',
          inputMode: 'decimal',
          placeholder: 'opcjonalnie',
        })}
      </div>
      {errorsOf('lower', 'upper', 'increment', 'startLoad')}

      {!forPlan && plans.length > 0 && (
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
        Dodaj ćwiczenie
      </button>
    </div>
  );
}

function Side({ chosen, onClick, children }: { chosen: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button role="radio" aria-checked={chosen} onClick={onClick}>
      {children}
    </button>
  );
}
