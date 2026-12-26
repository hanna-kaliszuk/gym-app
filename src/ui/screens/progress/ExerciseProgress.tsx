import { useExerciseList, useExerciseProgress, type ChartMetric } from '../../../core';
import { LineChart, type LinePoint } from '../../charts/LineChart';
import { formatResult } from '../../format';
import { BackLink } from '../../components';

const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });

const METRIC: Record<ChartMetric, { title: string; unit: string; note?: string }> = {
  load: { title: 'Ciężar roboczy', unit: 'kg' },
  assistance: { title: 'Wspomaganie', unit: 'kg', note: 'mniej = lepiej' },
  seconds: { title: 'Najlepszy czas', unit: 's' },
  reps: { title: 'Najwięcej powtórzeń', unit: '' },
};

/** Exercises with history, most recently done first. */
export function ExerciseProgressList({ onOpen }: { onOpen: (id: string) => void }) {
  const data = useExerciseList();
  if (!data) return null;
  if (data.length === 0) return <p className="muted">Po pierwszym treningu zobaczysz tu postępy każdego ćwiczenia.</p>;
  return (
    <div className="card">
      <ul className="list">
        {data.map(({ exercise: ex, best, lastAt: last }) => (
          <li key={ex.id}>
            <span>
              {ex.name}
              {ex.archived ? <span className="muted small"> · archiwum</span> : null}
              <br />
              <span className="muted small">
                rekord {formatResult(ex.type, best)} · ostatnio {DATE.format(last)}
              </span>
            </span>
            <button className="link" onClick={() => onOpen(ex.id)}>
              Szczegóły
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ExerciseProgress({
  exerciseId,
  onBack,
  onOpenSession,
}: {
  exerciseId: string;
  onBack: () => void;
  onOpenSession: (sessionId: string) => void;
}) {
  const data = useExerciseProgress(exerciseId);

  if (data === undefined) return null;
  if (data === null) return <BackLink onClick={onBack} />;
  const { exercise: ex, history, best, metric, points } = data;
  const m = METRIC[metric];
  const linePoints: LinePoint[] = points.map((p) => ({ id: p.sessionId, x: p.date, y: p.value, record: p.record }));

  return (
    <>
      <BackLink onClick={onBack} label="Ćwiczenia" />
      <h2 className="section-title">{ex.name}</h2>

      {best && (
        <div className="card stat">
          <span className="muted small">Rekord</span>
          <span className="stat-value">{formatResult(ex.type, best)}</span>
          <span className="muted small">{DATE.format(best.endedAt)}</span>
        </div>
      )}

      {history.length === 0 ? (
        <p className="muted">Brak zakończonych treningów z tym ćwiczeniem.</p>
      ) : (
        <>
          <div className="card">
            <h2>
              {m.title} {m.unit && <span className="muted small">({m.unit}{m.note ? `, ${m.note}` : ''})</span>}
            </h2>
            <LineChart points={linePoints} unit={m.unit} title={`${ex.name}: ${m.title.toLowerCase()}`} />
            <p className="muted small legend-note">
              <span className="diamond" aria-hidden="true" /> trening z rekordem
            </p>
          </div>

          <div className="card">
            <h2>Historia</h2>
            <ul className="list history">
              {history.map((h) => (
                <li key={h.sessionId}>
                  <span>
                    <strong>{DATE.format(h.date)}</strong> <span className="muted small">plan {h.planName}</span>
                    <br />
                    {h.sets.map(({ set: s, isRecord }, i) => (
                      <span key={s.id} className="set-chip">
                        {formatResult(ex.type, s)}
                        {isRecord ? <span className="record">rekord</span> : null}
                        {i < h.sets.length - 1 ? ' · ' : ''}
                      </span>
                    ))}
                  </span>
                  <button className="link" onClick={() => onOpenSession(h.sessionId)}>
                    Trening
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </>
  );
}

