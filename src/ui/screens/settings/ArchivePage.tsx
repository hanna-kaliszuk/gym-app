import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { matchesSearch, searchMatch, sortActivities, sortPlans, useArchive, type Archive, type ExerciseType, type PlanOrder } from '../../../core';
import { BackLink, CrossIcon, SearchIcon } from '../../components';
import { daysNote, timeNote } from '../../format';
import { saveOrder, storedOrder } from '../../planOrder';
import { SwipeRow, useLeavingRow } from '../../SwipeRow';
import { TYPE_LABEL } from '../exercises/ExerciseForm';
import { TypeFilter } from '../exercises/TypeFilter';
import { PlanSort } from '../plan/PlanSort';
import { ArchivedActivity, ArchivedExercise, ArchivedPlan } from './ArchivedPages';
import { RestoreQuestion, restoringActivity, restoringExercise, restoringPlan, type Restoring } from './restoring';

type Tab = keyof Archive;
const TABS: { id: Tab; name: string; none: string }[] = [
  { id: 'plans', name: 'Plany', none: 'Brak planów w archiwum.' },
  { id: 'exercises', name: 'Ćwiczenia', none: 'Brak ćwiczeń w archiwum.' },
  { id: 'activities', name: 'Aktywności', none: 'Brak aktywności w archiwum.' },
];

/** Each tab has its own order. Exercises have neither days nor a time. */
const ORDERS: Partial<Record<Tab, PlanOrder[]>> = { exercises: ['name', 'name-desc'] };
const storedOrders = (): Record<Tab, PlanOrder> => ({
  plans: storedOrder('archive-order-plans', 'name'),
  exercises: storedOrder('archive-order-exercises', 'name'),
  activities: storedOrder('archive-order-activities', 'name'),
});

/** Archived plans, exercises and activities. A row opens a page of that thing, where it can be restored or deleted; a swipe to the left restores it too. */
export function ArchivePage({ onBack }: { onBack: () => void }) {
  const data = useArchive();
  const [chosen, setChosen] = useState<{ tab: Tab; empty: boolean } | null>(null);
  const [query, setQuery] = useState('');
  const [chosenType, setChosenType] = useState<ExerciseType | ''>('');
  const [orders, setOrders] = useState(storedOrders);
  const [openId, setOpenId] = useState<string | null>(null);
  const [asking, setAsking] = useState<Restoring | null>(null);
  const { leaving, leave, error } = useLeavingRow();
  const field = useRef<HTMLInputElement>(null);
  // Back from one of them, the list is where it was.
  const scroll = useRef(0);
  useLayoutEffect(() => window.scrollTo(0, openId ? 0 : scroll.current), [openId]);
  if (!data) return null;

  const first = TABS.find((t) => data[t.id].length > 0)?.id;
  const empty = !first;
  // When the last thing of all is gone, the empty archive opens anew: on the middle tab.
  const tab = chosen?.empty === empty ? chosen.tab : (first ?? 'exercises');
  const choose = (t: Tab) => setChosen({ tab: t, empty });

  function open(id: string) {
    scroll.current = window.scrollY;
    choose(tab); // it stays, also when the last thing in it is restored
    setOpenId(id);
  }
  const page = { onBack: () => setOpenId(null) };
  const plan = tab === 'plans' && data.plans.find((p) => p.plan.id === openId)?.plan;
  if (plan) return <ArchivedPlan plan={plan} {...page} />;
  const exercise = tab === 'exercises' && data.exercises.find((e) => e.id === openId);
  if (exercise) return <ArchivedExercise exercise={exercise} {...page} />;
  const activity = tab === 'activities' && data.activities.find((a) => a.id === openId);
  if (activity) return <ArchivedActivity activity={activity} {...page} />;

  const type = tab === 'exercises' ? chosenType : '';
  const order = orders[tab];
  const byTime = order === 'time' || order === 'time-desc';
  function sort(next: PlanOrder) {
    setOrders({ ...orders, [tab]: next });
    saveOrder(`archive-order-${tab}`, next);
  }
  const { name, none } = TABS.find((t) => t.id === tab)!;

  const row = (what: Restoring, note: ReactNode) => (
    <SwipeRow key={what.id} leaving={what.id === leaving} onRestore={() => setAsking(what)}>
      <button onClick={() => open(what.id)}>
        <span className="activity-name">
          <Marked text={what.name} query={query} />
          <span className="muted small">{note}</span>
        </span>
        <span className="chevron" aria-hidden="true">
          ›
        </span>
      </button>
    </SwipeRow>
  );
  const rows = {
    plans: () =>
      sortPlans(data.plans, order).flatMap(({ plan: p, time, exercises }) => {
        if (matchesSearch(p.name, query)) return [row(restoringPlan(p), byTime ? timeNote(time) : daysNote(p.weekdays))];
        // Found by what is in it: say which exercises.
        const found = exercises.filter((e) => matchesSearch(e, query));
        if (found.length === 0) return [];
        return [
          row(
            restoringPlan(p),
            <>
              ma:{' '}
              {found.map((e, i) => (
                <span key={e}>
                  {i > 0 && ', '}
                  <Marked text={e} query={query} />
                </span>
              ))}
            </>,
          ),
        ];
      }),
    exercises: () =>
      (order === 'name-desc' ? [...data.exercises].reverse() : data.exercises)
        .filter((e) => (!type || e.type === type) && matchesSearch(e.name, query))
        .map((e) => row(restoringExercise(e), TYPE_LABEL[e.type])),
    activities: () =>
      sortActivities(data.activities, order)
        .filter((a) => matchesSearch(a.name, query))
        .map((a) => row(restoringActivity(a), byTime ? minutes(a.durationMin) : daysNote(a.weekdays))),
  }[tab]();

  return (
    <>
      <BackLink onClick={onBack} label="Ustawienia" />
      <div className="archive">
        <div className="kinds" role="tablist" aria-label="Archiwum">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={t.id === tab} onClick={() => choose(t.id)}>
              {t.name}
            </button>
          ))}
        </div>
        {data[tab].length > 0 && (
          <div className="find-row">
            <label className="search-field">
              <SearchIcon />
              <input
                ref={field}
                type="search"
                aria-label={`Szukaj w zakładce ${name}`}
                placeholder="Szukaj"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  className="clear"
                  aria-label="Wyczyść"
                  onClick={() => {
                    setQuery('');
                    field.current?.focus();
                  }}
                >
                  <span>
                    <CrossIcon />
                  </span>
                </button>
              )}
            </label>
            <PlanSort label={`Kolejność w zakładce ${name}`} value={order} onChange={sort} {...(ORDERS[tab] && { orders: ORDERS[tab] })} />
            {tab === 'exercises' && <TypeFilter value={type} onChange={setChosenType} />}
          </div>
        )}
        {error}
        <div role="tabpanel" aria-label={name}>
          {empty ? (
            <div className="none">
              <h2>Archiwum jest puste</h2>
              Tu trafiają zarchiwizowane plany, ćwiczenia i&nbsp;aktywności.
            </div>
          ) : data[tab].length === 0 ? (
            <p className="none">{none}</p>
          ) : rows.length === 0 ? (
            <p className="none" role="status">
              {query.trim() ? `Nic nie pasuje do „${query.trim()}”` : 'Nie ma ćwiczeń'}
              {type && ` w\u00a0typie „${TYPE_LABEL[type]}”`}.
              {type && (
                <>
                  <br />
                  Spróbuj zmienić filtry.
                </>
              )}
            </p>
          ) : (
            <ul className="list surface-list link-list">{rows}</ul>
          )}
        </div>
      </div>
      {asking && (
        <RestoreQuestion
          what={asking}
          onRestore={() => {
            setAsking(null);
            choose(tab);
            leave(asking.id, asking.run);
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </>
  );
}

const minutes = (min: number | undefined): string => (min === undefined ? 'brak\u00a0czasu' : `${min}\u00a0min`);

/** The part that was searched for is bold. */
function Marked({ text, query }: { text: string; query: string }) {
  const at = searchMatch(text, query);
  if (!at) return text;
  return (
    <>
      {text.slice(0, at[0])}
      <b>{text.slice(...at)}</b>
      {text.slice(at[1])}
    </>
  );
}
