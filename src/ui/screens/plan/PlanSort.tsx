import type { ArchiveOrder } from '../../../core';
import { SortIcon } from '../../components';
import { T } from '../../texts';

const GROUPS: [ArchiveOrder, string][][] = [
  [
    ['days', T.sort.daysUp],
    ['days-desc', T.sort.daysDown],
  ],
  [
    ['time', T.sort.timeUp],
    ['time-desc', T.sort.timeDown],
  ],
  [
    ['name', T.sort.nameUp],
    ['name-desc', T.sort.nameDown],
  ],
  [
    ['done', T.sort.done],
    ['archived', T.sort.archived],
  ],
];

/** The order of a list, one of `orders`. The phone's own list opens over the icon. */
export function PlanSort<O extends ArchiveOrder>({
  label,
  value,
  onChange,
  orders,
}: {
  label: string;
  value: O;
  onChange: (order: O) => void;
  orders: readonly O[];
}) {
  const offered = (id: ArchiveOrder) => (orders as readonly ArchiveOrder[]).includes(id);
  const groups = GROUPS.map((g) => g.filter(([id]) => offered(id))).filter((g) => g.length > 0);
  return (
    <span className="icon-btn sort type-filter">
      <SortIcon />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as O)}>
        {groups.flatMap((group, i) => [
          i > 0 && <hr key={i} />,
          ...group.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          )),
        ])}
      </select>
    </span>
  );
}
