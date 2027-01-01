import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { matchesSearch, searchMatch, ARCHIVE_ORDERS, sortArchived, useArchive, type Archive, type Archived, type ArchiveOrder, type ExerciseType } from '../../../core';
import { BackLink, CrossIcon, SearchIcon } from '../../components';
import { daysNote, SHORT_DATE } from '../../format';
import { saveOrder, storedOrder } from '../../planOrder';
import { SwipeRow, useLeavingRow } from '../../SwipeRow';
import { TYPE_LABEL } from '../exercises/ExerciseForm';
import { TypeFilter } from '../exercises/TypeFilter';
import { PlanSort } from '../plan/PlanSort';
import { ArchivedActivity, ArchivedExercise, ArchivedPlan } from './ArchivedPages';
import { RestoreQuestion, restoringActivity, restoringExercise, restoringPlan, type Restoring } from './restoring';
import { T } from '../../texts';

type Tab = keyof Archive;
const TABS: { id: Tab; name: string; none: string }[] = [
  { id: 'plans', name: T.archive.plans, none: T.archive.noPlans },
  { id: 'exercises', name: T.archive.exercises, none: T.archive.noExercises },
  { id: 'activities', name: T.archive.activities, none: T.archive.noActivities },
];

/** Each tab has its own order. Exercises have neither days nor a time. */
const ORDERS: Record<Tab, readonly ArchiveOrder[]> = {
  plans: ARCHIVE_ORDERS,
  exercises: ['name', 'name-desc', 'done', 'archived'],
  activities: ARCHIVE_ORDERS,
};
const storedOrders = (): Record<Tab, ArchiveOrder> => ({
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
  const plan = tab === 'plans' && data.plans.find((p) => p.thing.id === openId)?.thing;
  if (plan) return <ArchivedPlan plan={plan} {...page} />;
  const exercise = tab === 'exercises' && data.exercises.find((e) => e.thing.id === openId)?.thing;
  if (exercise) return <ArchivedExercise exercise={exercise} {...page} />;
  const activity = tab === 'activities' && data.activities.find((a) => a.thing.id === openId)?.thing;
  if (activity) return <ArchivedActivity activity={activity} {...page} />;

  const type = tab === 'exercises' ? chosenType : '';
  const order = orders[tab];
  function sort(next: ArchiveOrder) {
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
      sortArchived(data.plans, order).flatMap((item) => {
        const { thing: p, exercises } = item;
        if (matchesSearch(p.name, query)) return [row(restoringPlan(p), note(item, order, daysNote(p.weekdays), T.plan.aboutMinutes))];
        // Found by what is in it: say which exercises.
        const found = exercises.filter((e) => matchesSearch(e, query));
        if (found.length === 0) return [];
        return [
          row(
            restoringPlan(p),
            <>
              {T.archive.has}{' '}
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
      sortArchived(data.exercises, order)
        .filter(({ thing: e }) => (!type || e.type === type) && matchesSearch(e.name, query))
        .map((item) => row(restoringExercise(item.thing), note(item, order, TYPE_LABEL[item.thing.type]))),
    activities: () =>
      sortArchived(data.activities, order)
        .filter(({ thing: a }) => matchesSearch(a.name, query))
        .map((item) => row(restoringActivity(item.thing), note(item, order, daysNote(item.thing.weekdays)))),
  }[tab]();

  return (
    <>
      <BackLink onClick={onBack} label={T.settings.title} />
      <div className="archive">
        <div className="kinds" role="tablist" aria-label={T.archive.title}>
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
                aria-label={T.archive.searchIn(name)}
                placeholder={T.common.search}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  className="clear"
                  aria-label={T.common.clear}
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
            <PlanSort label={T.archive.orderIn(name)} value={order} onChange={sort} orders={ORDERS[tab]} />
            {tab === 'exercises' && <TypeFilter value={type} onChange={setChosenType} />}
          </div>
        )}
        {error}
        <div role="tabpanel" aria-label={name}>
          {empty ? (
            <div className="none">
              <h2>{T.archive.empty}</h2>
              {T.archive.about}
            </div>
          ) : data[tab].length === 0 ? (
            <p className="none">{none}</p>
          ) : rows.length === 0 ? (
            <p className="none" role="status">
              {!type ? T.archive.notFound(query.trim()) : query.trim() ? T.archive.notFoundOfType(query.trim(), TYPE_LABEL[type]) : T.archive.noneOfType(TYPE_LABEL[type])}
              {type && (
                <>
                  <br />
                  {T.archive.tryFilters}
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

/** Under the name: what the list is sorted by, or the `usual` note. */
function note({ thing, minutes, lastAt }: Archived<{ archivedAt?: number }>, order: ArchiveOrder, usual: string, inMinutes = T.units.minutesInOneLine): string {
  if (order === 'time' || order === 'time-desc') return minutes === null ? T.plan.noTime : inMinutes(minutes);
  if (order === 'done') return lastAt === null ? T.archive.neverDone : T.archive.lastOn(SHORT_DATE.format(lastAt));
  if (order === 'archived') return thing.archivedAt === undefined ? T.archive.noDate : T.archive.since(SHORT_DATE.format(thing.archivedAt));
  return usual;
}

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
