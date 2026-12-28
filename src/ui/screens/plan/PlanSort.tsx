import { type PlanOrder } from '../../../core';
import { SortIcon } from '../../components';

const GROUPS: [PlanOrder, string][][] = [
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
];

/** The order of a list. The phone's own list opens over the icon. `orders`: only these are offered. */
export function PlanSort({
  label,
  value,
  onChange,
  orders,
}: {
  label: string;
  value: PlanOrder;
  onChange: (order: PlanOrder) => void;
  orders?: readonly PlanOrder[];
}) {
  const groups = GROUPS.map((g) => g.filter(([id]) => !orders || orders.includes(id))).filter((g) => g.length > 0);
  return (
    <span className="icon-btn sort type-filter">
      <SortIcon />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as PlanOrder)}>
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
