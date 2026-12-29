import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Exercise, ExerciseHistoryData } from '../../../core';
import { ChevronIcon, CrossIcon, Dialog } from '../../components';
import { dayOf, formatSets } from '../../format';
import { pageNumbers } from '../../pageNumbers';
import { RoundButton } from '../DayHistory';

type Entry = ExerciseHistoryData['history'][number];

/** Rows on one page of the window. */
const PAGE = 6;
/** On the page itself: at least this many, also on a small phone, and never more than can fit. */
const LEAST = 2;
const MOST = 12;

/** The last workouts with an exercise, as many as fit on the screen; all of them in a window with pages. */
export function ExerciseWorkouts({
  exercise,
  history,
  page,
  onPage,
  onOpen,
}: {
  exercise: Exercise;
  /** Newest first. */
  history: Entry[];
  /** Open page of the window; null = closed. Kept by the screen, to be the same after coming back from a workout. */
  page: number | null;
  onPage: (page: number | null) => void;
  onOpen: (sessionId: string) => void;
}) {
  const [list, count] = useFitting(history.length);
  return (
    <section aria-label="Treningi">
      <div className="workouts-head">
        <h2>Treningi</h2>
        {count < history.length && (
          <button onClick={() => onPage(1)}>
            Wszystkie ({history.length})
            <ChevronIcon />
          </button>
        )}
      </div>
      <ul className="workout-rows" ref={list}>
        {history.slice(0, count).map((h) => (
          <Row key={h.sessionId} exercise={exercise} entry={h} onOpen={onOpen} />
        ))}
      </ul>
      {page !== null && <AllWorkouts exercise={exercise} history={history} page={page} onPage={onPage} onOpen={onOpen} />}
    </section>
  );
}

function Row({ exercise, entry: { sessionId, date, planName, sets }, onOpen }: { exercise: Exercise; entry: Entry; onOpen: (sessionId: string) => void }) {
  return (
    <li>
      <button onClick={() => onOpen(sessionId)}>
        <span className="what">
          <span>
            {dayOf(date)}
            {sets.some((s) => s.isRecord) && <span className="record">rekord</span>}
          </span>
          <b>{formatSets(exercise.type, sets.map((s) => s.set))}</b>
        </span>
        <span className="caps">{planName}</span>
        <ChevronIcon />
      </button>
    </li>
  );
}

function AllWorkouts({
  exercise,
  history,
  page: wanted,
  onPage,
  onOpen,
}: {
  exercise: Exercise;
  history: Entry[];
  page: number;
  onPage: (page: number | null) => void;
  onOpen: (sessionId: string) => void;
}) {
  const count = Math.ceil(history.length / PAGE);
  const page = Math.min(wanted, count); // a workout opened from the last page may have been deleted
  return (
    <Dialog label="Wszystkie treningi" className="window workouts" onClose={() => onPage(null)}>
      <div className="workouts-title">
        <div>
          <h2>Wszystkie treningi</h2>
          <span>{exercise.name}</span>
        </div>
        <RoundButton label="Zamknij" onClick={() => onPage(null)}>
          <CrossIcon />
        </RoundButton>
      </div>
      {/* As high on every page, so that the numbers do not move under the finger. */}
      <div className={count > 1 ? 'pages' : undefined}>
        <ul className="workout-rows">
          {history.slice((page - 1) * PAGE, page * PAGE).map((h) => (
            <Row key={h.sessionId} exercise={exercise} entry={h} onOpen={onOpen} />
          ))}
        </ul>
      </div>
      {count > 1 && (
        <nav className="page-numbers" aria-label="Strony">
          {pageNumbers(page, count).map((n, i) =>
            n === null ? (
              <span key={`gap ${i}`}>…</span>
            ) : (
              <button key={n} aria-label={`Strona ${n}`} aria-current={n === page ? 'page' : undefined} onClick={() => onPage(n)}>
                {n}
              </button>
            ),
          )}
        </nav>
      )}
    </Dialog>
  );
}

const onResize = (changed: () => void) => {
  window.addEventListener('resize', changed);
  return () => window.removeEventListener('resize', changed);
};
/** Not innerHeight: in the browser that one changes with every scroll. */
const screenSize = () => `${document.documentElement.clientWidth} ${document.documentElement.clientHeight}`;

/**
 * How many rows of a list end above the bar at the bottom while the page is not scrolled. They
 * are measured before anything is painted, as a row with many results can have two lines.
 */
function useFitting(total: number): [React.RefObject<HTMLUListElement | null>, number] {
  const list = useRef<HTMLUListElement>(null);
  const size = useSyncExternalStore(onResize, screenSize);
  const [fits, setFits] = useState<{ size: string; count: number } | null>(null);
  const known = fits?.size === size ? fits.count : null;
  useLayoutEffect(() => {
    if (known !== null || !list.current) return;
    const bar = document.querySelector('.tabbar')?.getBoundingClientRect().top ?? window.innerHeight;
    const rows = [...list.current.children].filter((li) => li.getBoundingClientRect().bottom + window.scrollY <= bar - 8);
    setFits({ size, count: Math.max(LEAST, rows.length) });
  }, [known, size]);
  return [list, Math.min(total, known ?? MOST)];
}
