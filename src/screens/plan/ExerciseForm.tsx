import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../db/db';
import {
  archiveExercise,
  createExercise,
  deleteExercise,
  hasHistory,
  plansUsing,
  restoreExercise,
  updateExercise,
  validateExercise,
  type ExerciseInput,
} from '../../db/plans';
import type { Exercise, ExerciseType } from '../../db/types';
import { formatNumber, parseNumber } from '../../domain/numbers';
import { BackLink, ConfirmButton } from '../../ui';

export const TYPE_OPTIONS: { value: ExerciseType; label: string; hint: string }[] = [
  { value: 'weight', label: 'Ciężar i powtórzenia', hint: 'np. przysiad ze sztangą' },
  { value: 'assisted', label: 'Wspomaganie i powtórzenia', hint: 'mniej wspomagania = lepiej' },
  { value: 'bodyweight', label: 'Powtórzenia', hint: 'bez ciężaru, można dodać obciążenie' },
  { value: 'time', label: 'Czas', hint: 'sekundy, opcjonalny ciężar' },
];

type Field = keyof ExerciseInput;

/** New or existing exercise. New ones can be added to any plans right away (spec §4). */
export function ExerciseForm({
  exercise,
  presetPlanId,
  onDone,
  onCancel,
}: {
  exercise?: Exercise;
  presetPlanId?: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const isNew = !exercise;
  const [name, setName] = useState(exercise?.name ?? '');
  const [type, setType] = useState<ExerciseType>(exercise?.type ?? 'weight');
  const [unilateral, setUnilateral] = useState(exercise?.unilateral ?? false);
  const [lower, setLower] = useState(exercise ? String(exercise.lower) : '8');
  const [upper, setUpper] = useState(exercise ? String(exercise.upper) : '12');
  const [increment, setIncrement] = useState(exercise ? formatNumber(exercise.increment) : '2,5');
  const [startLoad, setStartLoad] = useState(exercise?.startLoad !== undefined ? formatNumber(exercise.startLoad) : '');
  const [planIds, setPlanIds] = useState<string[]>(presetPlanId ? [presetPlanId] : []);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);

  const info = useLiveQuery(async () => ({
    plans: await db.plans.toArray(),
    usedIn: exercise ? (await plansUsing(db, exercise.id)).map((p) => p.name) : [],
    history: exercise ? await hasHistory(db, exercise.id) : false,
  }), [exercise?.id]);

  const unit = type === 'time' ? 's' : 'powt.';

  function toInput(): ExerciseInput {
    const sl = startLoad.trim() === '' ? undefined : (parseNumber(startLoad) ?? NaN);
    return {
      name,
      type,
      unilateral,
      lower: parseNumber(lower) ?? NaN,
      upper: parseNumber(upper) ?? NaN,
      increment: parseNumber(increment) ?? NaN,
      ...(sl !== undefined ? { startLoad: sl } : {}),
    };
  }

  async function save() {
    setFailure(null);
    const input = toInput();
    const errs = validateExercise(input, await db.exercises.toArray(), exercise?.id);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try {
      if (isNew) await createExercise(db, input, planIds.map((planId) => ({ planId })));
      else await updateExercise(db, exercise.id, input);
      onDone();
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Nie udało się zapisać');
    }
  }

  const err = (f: Field) => (errors[f] ? <span className="error small">{errors[f]}</span> : null);

  return (
    <>
      <BackLink onClick={onCancel} />
      <div className="card form">
        <h2>{isNew ? 'Nowe ćwiczenie' : 'Edytuj ćwiczenie'}</h2>
        {exercise?.archived && <p className="tag">w archiwum</p>}

        <label className="field">
          <span>Nazwa (po angielsku)</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="sentences" />
          {err('name')}
        </label>

        <fieldset className="field">
          <legend>Typ</legend>
          {TYPE_OPTIONS.map((o) => (
            <label key={o.value} className="radio">
              <input type="radio" name="type" checked={type === o.value} onChange={() => setType(o.value)} />
              <span>
                {o.label}
                <br />
                <span className="muted small">{o.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <label className="toggle">
          <span>
            Jednostronne
            <br />
            <span className="muted small">wynik wpisujesz na stronę</span>
          </span>
          <input type="checkbox" checked={unilateral} onChange={(e) => setUnilateral(e.target.checked)} />
        </label>

        <div className="two">
          <label className="field">
            <span>Dolny limit ({unit})</span>
            <input className="input" inputMode="numeric" value={lower} onChange={(e) => setLower(e.target.value)} />
            {err('lower')}
          </label>
          <label className="field">
            <span>Górny limit ({unit})</span>
            <input className="input" inputMode="numeric" value={upper} onChange={(e) => setUpper(e.target.value)} />
            {err('upper')}
          </label>
        </div>

        <div className="two">
          <label className="field">
            <span>Skok (kg)</span>
            <input className="input" inputMode="decimal" value={increment} onChange={(e) => setIncrement(e.target.value)} />
            {err('increment')}
          </label>
          <label className="field">
            <span>{type === 'assisted' ? 'Start. wspomaganie' : 'Ciężar startowy'} (kg)</span>
            <input
              className="input"
              inputMode="decimal"
              value={startLoad}
              placeholder="opcjonalnie"
              onChange={(e) => setStartLoad(e.target.value)}
            />
            {err('startLoad')}
          </label>
        </div>

        {isNew && info && info.plans.length > 0 && (
          <fieldset className="field">
            <legend>Dodaj do planów</legend>
            {info.plans.map((p) => (
              <label key={p.id} className="toggle">
                <span>{p.name}</span>
                <input
                  type="checkbox"
                  checked={planIds.includes(p.id)}
                  onChange={(e) => setPlanIds(e.target.checked ? [...planIds, p.id] : planIds.filter((x) => x !== p.id))}
                />
              </label>
            ))}
            <span className="muted small">Domyślnie 3 serie i 90 s przerwy — zmienisz to w planie.</span>
          </fieldset>
        )}

        {failure && <p className="error">{failure}</p>}
        <button className="btn" onClick={save}>
          {isNew ? 'Dodaj ćwiczenie' : 'Zapisz'}
        </button>
      </div>

      {exercise && info && (
        <div className="card">
          {exercise.archived ? (
            <button
              className="btn secondary"
              onClick={async () => {
                await restoreExercise(db, exercise.id);
                onDone();
              }}
            >
              Przywróć z archiwum
            </button>
          ) : (
            <ConfirmButton
              label="Archiwizuj ćwiczenie"
              confirmLabel="Archiwizuj"
              question={
                <>
                  Ćwiczenie zniknie z biblioteki
                  {info.usedIn.length ? <> i z planów: {info.usedIn.join(', ')}</> : null}. Historia i rekordy zostaną.
                </>
              }
              onConfirm={async () => {
                await archiveExercise(db, exercise.id);
                onDone();
              }}
            />
          )}
          {!info.history && (
            <ConfirmButton
              label="Usuń na zawsze"
              confirmLabel="Usuń"
              question="To ćwiczenie nie ma historii, więc można je usunąć całkowicie."
              onConfirm={async () => {
                await deleteExercise(db, exercise.id);
                onDone();
              }}
            />
          )}
        </div>
      )}
    </>
  );
}
