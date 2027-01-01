import { useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { T } from './texts';

const onResize = (changed: () => void) => {
  window.addEventListener('resize', changed);
  return () => window.removeEventListener('resize', changed);
};
/** Not innerHeight: in the browser that one changes with every scroll. */
const screenSize = () => `${document.documentElement.clientWidth} ${document.documentElement.clientHeight}`;

/** Room for the dots under the cards. */
const DOTS = 24;
/** With more cards than this, a number says more than dots. */
const MOST_DOTS = 6;

/**
 * A list that fits on the screen: as many rows as end above the bar (or the buttons of a summary) at the bottom, the others on the
 * next cards, swiped sideways. The page around it is marked with `data-fit`; what is under the
 * list on that page stays in view too. All rows must have the same height.
 */
export function SwipeCards<T>({
  items,
  row,
  head,
  least = 1,
  fixed,
  above,
  className,
  card,
  onCard,
}: {
  items: T[];
  /** One <li>, with its key. */
  row: (item: T) => ReactNode;
  /** One <li class="table-head"> over the rows of every card. */
  head?: ReactNode;
  /** On a card at least this many, also on a small phone, where the page then scrolls. */
  least?: number;
  /** In a window: always this many on a card, whatever the screen. */
  fixed?: number;
  /** What can change over the list and move it; when it does, the rows are counted again. */
  above?: string;
  /** The look of a card. */
  className: string;
  /** The card in view, from 0. Kept by the page, to be the same after coming back to it. */
  card: number;
  onCard: (card: number) => void;
}) {
  const cards = useRef<HTMLDivElement>(null);
  const size = useSyncExternalStore(onResize, screenSize);
  // `total` too: with fewer rows they may all fit.
  const measured = `${size} ${items.length} ${above ?? ''}`;
  const [fits, setFits] = useState<{ measured: string; count: number } | null>(null);

  // Before anything is painted: all rows are on one card then.
  useLayoutEffect(() => {
    const el = cards.current;
    const first = el?.querySelector('li:not(.table-head)');
    if (fixed || !el || !first || fits?.measured === measured) return;
    const list = el.firstElementChild!.getBoundingClientRect();
    const { top, height } = first.getBoundingClientRect();
    const step = height + 1; // the line between rows
    const under = el.closest('[data-fit]')!.getBoundingClientRect().bottom - list.bottom;
    // Not there while the keyboard is open.
    const tabs = document.querySelector('.tabbar, .summary-end')?.getBoundingClientRect();
    const bar = tabs?.height ? tabs.top : window.innerHeight - 96;
    const room = bar - 12 - under - (top + window.scrollY);
    const all = items.length * step - 1 <= room;
    setFits({ measured, count: all ? items.length : Math.max(least, Math.floor((room - DOTS + 1) / step)) });
  }, [fits, measured, items.length, least, fixed]);

  const known = fixed !== undefined || fits?.measured === measured;
  const count = fixed ?? (known ? fits!.count : items.length);
  const parts = Array.from({ length: Math.ceil(items.length / count) }, (_, i) => items.slice(i * count, (i + 1) * count));
  const shown = Math.min(card, parts.length - 1);

  /** From the start of one card to the start of the next one. */
  const stepOf = (el: HTMLElement) => {
    const [a, b] = el.children as unknown as HTMLElement[];
    return a && b ? b.offsetLeft - a.offsetLeft : 1;
  };
  // Back on the page, or with another number of rows on a card: the same card, without any movement.
  const wanted = useRef(shown);
  wanted.current = shown;
  useLayoutEffect(() => {
    const el = cards.current;
    if (!el || !known) return;
    const place = () => (el.scrollLeft = wanted.current * stepOf(el));
    if (el.clientWidth > 0) return void place();
    // In a window that is only about to open there is nothing to scroll yet.
    const opened = new ResizeObserver(() => {
      if (el.clientWidth === 0) return;
      opened.disconnect();
      place();
    });
    opened.observe(el);
    return () => opened.disconnect();
  }, [known, count]);

  return (
    <div className="cards">
      <div
        className="swipe-cards"
        ref={cards}
        onScroll={(e) => {
          const now = Math.max(0, Math.min(parts.length - 1, Math.round(e.currentTarget.scrollLeft / stepOf(e.currentTarget))));
          if (known && now !== card) onCard(now);
        }}
      >
        {parts.map((part, i) => (
          <ul key={i} className={className}>
            {head}
            {part.map(row)}
          </ul>
        ))}
      </div>
      {parts.length > 1 && (
        <div className="dots" role="img" aria-label={T.nav.card(shown + 1, parts.length)}>
          {parts.length <= MOST_DOTS ? parts.map((_, i) => <i key={i} className={i === shown ? 'on' : ''} />) : T.common.place(shown + 1, parts.length)}
        </div>
      )}
    </div>
  );
}
