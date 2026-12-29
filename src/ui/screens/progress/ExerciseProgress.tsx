import { useExercisePeriod, type ChartMetric, type PeriodChoice } from '../../../core';
import { LineChart, type LinePoint } from '../../charts/LineChart';
import { formatResult, SHORT_DATE } from '../../format';
import { BackLink, ListRow, PeriodPicker } from '../../components';
import { useTitle } from '../../title';

const METRIC: Record<ChartMetric, { title: string; unit: string; note?: string }> = {
  load: { title: 'Ciężar roboczy', unit: 'kg' },
  assistance: { title: 'Wspomaganie', unit: 'kg', note: 'mniej = lepiej' },
  seconds: { title: 'Najlepszy czas', unit: 's' },
  reps: { title: 'Najwięcej powtórzeń', unit: '' },
};

export function ExerciseProgress({
  exerciseId,
  choice,
  onChoice,
  onBack,
  onOpenSession,
}: {
  exerciseId: string;
  /** Period of the chart and history; the record is always the best ever. */
  choice: PeriodChoice;
  onChoice: (choice: PeriodChoice) => void;
  onBack: () => void;
  onOpenSession: (sessionId: string) => void;
}) {
  const data = useExercisePeriod(exerciseId, choice);
  useTitle(data?.exercise.name ?? null);

  if (data === undefined) return null;
  if (data === null) return <BackLink onClick={onBack} />;
  const { exercise: ex, history, best, metric, shown } = data;
  const m = METRIC[metric];
  const linePoints: LinePoint[] = shown.points.map((p) => ({ id: p.sessionId, x: p.date, y: p.value, record: p.record }));

  return (
    <>
      <BackLink onClick={onBack} label="Postępy" />

      {best && (
        <div className="card stat">
          <span className="muted small">Rekord</span>
          <span className="stat-value">{formatResult(ex.type, best)}</span>
          <span className="muted small">{SHORT_DATE.format(best.endedAt)}</span>
        </div>
      )}

      {history.length === 0 ? (
        <p className="muted">Brak zakończonych treningów z tym ćwiczeniem.</p>
      ) : (
        <>
          <PeriodPicker value={choice} onChange={onChoice} oldest={history[history.length - 1]!.date} />
          <div className="card">
            <h2>
              {m.title} {m.unit && <span className="muted small">({m.unit}{m.note ? `, ${m.note}` : ''})</span>}
            </h2>
            {linePoints.length === 0 ? (
              <p className="muted">W tym okresie nie było tego ćwiczenia.</p>
            ) : (
              <>
                <LineChart points={linePoints} unit={m.unit} title={`${ex.name}: ${m.title.toLowerCase()}`} />
                <p className="muted small legend-note">
                  <span className="diamond" aria-hidden="true" /> trening z rekordem
                </p>
              </>
            )}
          </div>

          {shown.history.length > 0 && (
            <div className="card">
              <h2>Historia</h2>
              <ul className="list history">
                {shown.history.map((h) => (
                  <ListRow key={h.sessionId} onClick={() => onOpenSession(h.sessionId)}>
                    <strong>{SHORT_DATE.format(h.date)}</strong> <span className="muted small">plan {h.planName}</span>
                    <br />
                    {h.sets.map(({ set: s, isRecord }, i) => (
                      <span key={s.id} className="set-chip">
                        {s.side ? `${s.side} ` : ''}{formatResult(ex.type, s)}
                        {isRecord ? <span className="record">rekord</span> : null}
                        {i < h.sets.length - 1 ? ' · ' : ''}
                      </span>
                    ))}
                  </ListRow>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </>
  );
}

