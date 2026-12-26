import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { LineChart } from '../../charts/LineChart';
import { db } from '../../db/db';
import { archiveMetric, createMetric, deleteMeasurement, saveMeasurement } from '../../db/body';
import type { Metric } from '../../db/types';
import { dateKey } from '../../domain/dates';
import { formatNumber, parseNumber, plural } from '../../domain/numbers';
import { metricSeries, metricSummary } from '../../domain/progress';
import { ConfirmButton } from '../../ui';

const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });
const fromKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
};
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${formatNumber(Math.abs(n))}`;

/** Body weight and circumferences: quick entry for all at once, one small chart per metric. */
export function BodyProgress() {
  const data = useLiveQuery(async () => ({
    metrics: (await db.metrics.toArray()).filter((m) => !m.archived).sort((a, b) => a.order - b.order),
    measurements: await db.measurements.toArray(),
  }));
  const [open, setOpen] = useState<string | null>(null);
  if (!data) return null;

  const withValues = data.metrics.filter((m) => data.measurements.some((v) => v.metricId === m.id));
  const empty = data.metrics.filter((m) => !withValues.includes(m));

  return (
    <>
      <MeasurementForm metrics={data.metrics} />
      {withValues.map((m) => {
        const series = metricSeries(m.id, data.measurements);
        const s = metricSummary(series);
        return (
          <div className="card" key={m.id}>
            <div className="metric-head">
              <h2>{m.name}</h2>
              {s.latest && (
                <span className="metric-value">
                  {formatNumber(s.latest.value)} {m.unit}
                </span>
              )}
            </div>
            {s.latest && (
              <p className="muted small">
                {DATE.format(fromKey(s.latest.date))}
                {s.changeSincePrevious !== null && <> · {signed(s.changeSincePrevious)} {m.unit} od poprzedniego</>}
                {s.changeSinceFirst !== null && series.length > 2 && <> · {signed(s.changeSinceFirst)} {m.unit} od początku</>}
              </p>
            )}
            {series.length > 1 && (
              <LineChart
                height={140}
                unit={m.unit}
                title={m.name}
                points={series.map((v) => ({ id: v.id, x: fromKey(v.date).getTime(), y: v.value }))}
              />
            )}
            {series.length > 0 && (
              <button className="link" onClick={() => setOpen(open === m.id ? null : m.id)}>
                {open === m.id ? 'Ukryj wpisy' : `Wpisy (${series.length})`}
              </button>
            )}
            {open === m.id && (
              <ul className="list">
                {[...series].reverse().map((v) => (
                  <li key={v.id}>
                    <span>
                      {DATE.format(fromKey(v.date))}: <strong>{formatNumber(v.value)} {m.unit}</strong>
                    </span>
                    <button className="link danger" onClick={() => deleteMeasurement(db, v.id)}>
                      Usuń
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {!m.builtin && (
              <ConfirmButton
                label="Usuń ten pomiar z listy"
                confirmLabel="Usuń"
                question={<>Ukryć „{m.name}”? Zapisane wartości zostaną.</>}
                onConfirm={() => archiveMetric(db, m.id)}
              />
            )}
          </div>
        );
      })}
      {empty.length > 0 && (
        <div className="card">
          <h2>Bez pomiarów</h2>
          <ul className="list">
            {empty.map((m) => (
              <li key={m.id}>
                <span>{m.name}</span>
                {!m.builtin && (
                  <ConfirmButton
                    label="Usuń"
                    confirmLabel="Usuń"
                    question={<>Usunąć „{m.name}” z listy?</>}
                    onConfirm={() => archiveMetric(db, m.id)}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <NewMetric />
    </>
  );
}

function MeasurementForm({ metrics }: { metrics: Metric[] }) {
  const [date, setDate] = useState(() => dateKey(new Date()));
  const [values, setValues] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ error: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const entries = Object.entries(values).filter(([, v]) => v.trim() !== '');
    if (!entries.length) return setMsg({ error: true, text: 'Wpisz co najmniej jedną wartość' });
    const parsed = entries.map(([id, v]) => [id, parseNumber(v)] as const);
    const bad = parsed.find(([, v]) => v === null || v <= 0);
    if (bad) return setMsg({ error: true, text: `Zła wartość: ${metrics.find((m) => m.id === bad[0])?.name}` });
    setBusy(true);
    try {
      for (const [id, v] of parsed) await saveMeasurement(db, id, date, v!);
      // Clear only what was saved: anything typed while saving stays.
      setValues((cur) => Object.fromEntries(Object.entries(cur).filter(([id, v]) => v !== values[id])));
      setMsg({ error: false, text: `Zapisano ${parsed.length} ${plural(parsed.length, 'pomiar', 'pomiary', 'pomiarów')}.` });
    } catch (e) {
      setMsg({ error: true, text: e instanceof Error ? e.message : 'Błąd' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card form">
      <h2>Dodaj pomiary</h2>
      <label className="field">
        <span>Data</span>
        <input className="input" type="date" value={date} max={dateKey(new Date())} onChange={(e) => setDate(e.target.value)} />
      </label>
      <div className="two">
        {metrics.map((m) => (
          <label className="field" key={m.id}>
            <span>
              {m.name} ({m.unit})
            </span>
            <input
              className="input"
              inputMode="decimal"
              value={values[m.id] ?? ''}
              onChange={(e) => setValues({ ...values, [m.id]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <p className="muted small">Puste pola są pomijane. Ponowny wpis z tą samą datą zastępuje poprzedni.</p>
      {msg && <p className={msg.error ? 'error small' : 'small'}>{msg.text}</p>}
      <button className="btn" onClick={save} disabled={busy}>
        Zapisz pomiary
      </button>
    </div>
  );
}

function NewMetric() {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<Metric['unit']>('cm');
  const [error, setError] = useState<string | null>(null);
  if (!adding)
    return (
      <button className="btn secondary" onClick={() => setAdding(true)}>
        + Własny pomiar
      </button>
    );
  return (
    <div className="card form">
      <label className="field">
        <span>Nazwa pomiaru</span>
        <input className="input" value={name} autoFocus onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        <span>Jednostka</span>
        <select className="select" value={unit} onChange={(e) => setUnit(e.target.value as Metric['unit'])}>
          <option value="cm">cm</option>
          <option value="kg">kg</option>
        </select>
      </label>
      {error && <p className="error small">{error}</p>}
      <div className="row">
        <button
          className="btn"
          onClick={async () => {
            try {
              await createMetric(db, name, unit);
              setAdding(false);
              setName('');
              setError(null);
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Błąd');
            }
          }}
        >
          Dodaj
        </button>
        <button className="btn secondary" onClick={() => setAdding(false)}>
          Anuluj
        </button>
      </div>
    </div>
  );
}
