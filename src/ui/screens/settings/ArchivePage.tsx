import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { matchesSearch, searchMatch, useArchive, type Archive, type ExerciseType } from '../../../core';
import { BackLink, CrossIcon, ListRow, SearchIcon } from '../../components';
import { formatWeekdays } from '../../format';
import { TYPE_LABEL } from '../exercises/ExerciseForm';
import { TypeFilter } from '../exercises/TypeFilter';
import { ArchivedActivity, ArchivedExercise, ArchivedPlan } from './ArchivedPages';

type Tab = keyof Archive;
const TABS: { id: Tab; name: string; none: string }[] = [
  { id: 'plans', name: 'Plany', none: 'Brak planów w archiwum.' },
  { id: 'exercises', name: 'Ćwiczenia', none: 'Brak ćwiczeń w archiwum.' },
  { id: 'activities', name: 'Aktywności', none: 'Brak aktywności w archiwum.' },
];
/** With more than this many things in any tab there is a search field; the same for exercises and their types. */
const FEW = 2;

/** Archived plans, exercises and activities. A row opens a page of that thing, where it can be restored or deleted. */
export function ArchivePage({ onBack }: { onBack: () => void }) {
  const data = useArchive();
  const [chosen, setChosen] = useState<{ tab: Tab; empty: boolean } | null>(null);
  const [typed, setTyped] = useState('');
  const [chosenType, setChosenType] = useState<ExerciseType | ''>('');
  const [openId, setOpenId] = useState<string | null>(null);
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

  // What is hidden does not work in secret.
  const canSearch = TABS.some((t) => data[t.id].length > FEW);
  const query = canSearch ? typed : '';
  const canFilter = tab === 'exercises' && data.exercises.length > FEW;
  const type = canFilter ? chosenType : '';
  const { name, none } = TABS.find((t) => t.id === tab)!;

  const row = (id: string, title: string, note: ReactNode) => (
    <ListRow key={id} onClick={() => open(id)}>
      <span className="activity-name">
        <Marked text={title} query={query} />
        <span className="muted small">{note}</span>
      </span>
    </ListRow>
  );
  const rows = {
    plans: () =>
      data.plans.flatMap(({ plan: p, exercises }) => {
        if (matchesSearch(p.name, query)) return [row(p.id, p.name, formatWeekdays(p.weekdays))];
        // Found by what is in it: say which exercises.
        const found = exercises.filter((e) => matchesSearch(e, query));
        if (found.length === 0) return [];
        return [
          row(
            p.id,
            p.name,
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
      data.exercises.filter((e) => (!type || e.type === type) && matchesSearch(e.name, query)).map((e) => row(e.id, e.name, TYPE_LABEL[e.type])),
    activities: () => data.activities.filter((a) => matchesSearch(a.name, query)).map((a) => row(a.id, a.name, formatWeekdays(a.weekdays))),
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
        {canSearch && data[tab].length > 0 && (
          <div className="find-row">
            <label className="search-field">
              <SearchIcon />
              <input
                ref={field}
                type="search"
                aria-label={`Szukaj w zakładce ${name}`}
                placeholder="Szukaj"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
              {typed && (
                <button
                  className="clear"
                  aria-label="Wyczyść"
                  onClick={() => {
                    setTyped('');
                    field.current?.focus();
                  }}
                >
                  <span>
                    <CrossIcon />
                  </span>
                </button>
              )}
            </label>
            {canFilter && <TypeFilter value={type} onChange={setChosenType} />}
          </div>
        )}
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
    </>
  );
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
