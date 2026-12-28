import type { ArchiveOrder } from '../../../core';
import { SortIcon } from '../../components';

const GROUPS: [ArchiveOrder, string][][] = [
  [
    ['days', 'Dni: od poniedziałku'],
    ['days-desc', 'Dni: od niedzieli'],
  ],
  [
    ['time', 'Czas: od najkrótszego'],
    ['time-desc', 'Czas: od najdłuższego'],
  ],
  [
    ['name', 'Nazwa: od A do Z'],
    ['name-desc', 'Nazwa: od Z do A'],
  ],
  [
    ['done', 'Ostatnio robione'],
    ['archived', 'Ostatnio zarchiwizowane'],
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
