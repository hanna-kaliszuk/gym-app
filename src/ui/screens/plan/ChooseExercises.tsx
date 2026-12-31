import type { ReactNode } from 'react';
import { matchesSearch, type Exercise, type ExerciseType } from '../../../core';
import { PlusIcon, SearchIcon } from '../../components';
import { SwipeCards } from '../../SwipeCards';
import { TypeFilter } from '../exercises/TypeFilter';

/** What was searched for and where the list was; kept by the page, to be the same after coming back. */
export interface ListPlace {
  query: string;
  type: ExerciseType | ''; // '' = all
  card: number;
}
export const LIST_START: ListPlace = { query: '', type: '', card: 0 };

/** Exercises to put in a plan, several at once. The number in a circle = its place in the plan. */
export function ChooseExercises({
  exercises,
  chosen,
  onToggle,
  onNew,
  place,
  onPlace,
}: {
  /** Without the archived ones, by name. */
  exercises: Exercise[];
  /** Ids, in the order of the plan. */
  chosen: string[];
  onToggle: (id: string) => void;
  /** With the name that was searched for and not found. */
  onNew: (name: string) => void;
  place: ListPlace;
  onPlace: (place: ListPlace) => void;
}) {
  const { query, type, card } = place;
  const searched = query.trim();
  const shown = exercises.filter((e) => (!type || e.type === type) && matchesSearch(e.name, query));

  if (exercises.length === 0) {
    return (
      <Nothing title="Nie masz jeszcze ćwiczeń" text={'Dodaj pierwsze, a\u00a0od\u00a0razu trafi do tego planu.'}>
        <button className="btn action with-icon" onClick={() => onNew('')}>
          <PlusIcon />
          Nowe ćwiczenie
        </button>
      </Nothing>
    );
  }
  return (
    <>
      <div className="find-row">
        <label className="search-field">
          <SearchIcon />
          <input
            type="search"
            aria-label="Szukaj ćwiczenia"
            placeholder="Szukaj"
            value={query}
            onChange={(e) => onPlace({ ...place, query: e.target.value, card: 0 })}
          />
        </label>
        <TypeFilter value={type} onChange={(next) => onPlace({ ...place, type: next, card: 0 })} />
        <button className="round-add" aria-label="Nowe ćwiczenie" onClick={() => onNew(shown.length === 0 ? searched : '')}>
          <PlusIcon />
        </button>
      </div>
      {shown.length === 0 ? (
        <Nothing
          title={searched && !type ? `Nie ma „${searched}”` : 'Nie ma takich ćwiczeń'}
          text={`${type ? 'Zmień typ ćwiczeń albo dodaj nowe.' : 'Możesz dodać to ćwiczenie teraz.'}${chosen.length > 0 ? ' Zaznaczone wcześniej zostaną.' : ''}`}
        >
          <button className="btn raised with-icon" onClick={() => onNew(searched)}>
            <PlusIcon />
            Nowe ćwiczenie
          </button>
        </Nothing>
      ) : (
        <SwipeCards
          key={`${type} ${query}`}
          className="pick-list"
          items={shown}
          least={3}
          card={card}
          onCard={(next) => onPlace({ ...place, card: next })}
          row={(e) => {
            const at = chosen.indexOf(e.id) + 1;
            return (
              <li key={e.id}>
                <button aria-pressed={at > 0} aria-label={at > 0 ? `${e.name}, ${at}. w planie` : e.name} onClick={() => onToggle(e.id)}>
                  <span className="pick-name">{e.name}</span>
                  <span className="pick-mark">{at > 0 && at}</span>
                </button>
              </li>
            );
          }}
        />
      )}
    </>
  );
}

function Nothing({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="pick-nothing">
      <h2>{title}</h2>
      <p className="muted">{text}</p>
      {children}
    </section>
  );
}
