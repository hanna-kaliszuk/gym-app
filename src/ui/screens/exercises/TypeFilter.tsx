import type { ExerciseType } from '../../../core';
import { FilterIcon } from '../../components';
import { TYPE_LABEL, TYPES } from './ExerciseForm';
import { T } from '../../texts';

/** Only exercises of one type ('' = all). The phone's own list opens over the icon; with a type chosen the circle is orange. */
export function TypeFilter({ value, onChange }: { value: ExerciseType | ''; onChange: (type: ExerciseType | '') => void }) {
  return (
    <span className={`round-add type-filter ${value ? 'on' : ''}`}>
      <FilterIcon />
      <select aria-label={T.exercise.typesFilter} value={value} onChange={(e) => onChange(e.target.value as ExerciseType | '')}>
        <option value="">{T.exercise.allTypes}</option>
        {TYPES.map((t) => (
          <option key={t} value={t}>
            {TYPE_LABEL[t]}
          </option>
        ))}
      </select>
    </span>
  );
}
