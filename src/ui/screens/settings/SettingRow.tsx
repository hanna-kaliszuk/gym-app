import type { ReactNode } from 'react';
import { ChevronIcon } from '../../components';

/**
 * A name in small capitals and its value. Only the value with its arrow is the button: only it moves
 * when pressed. `quiet`: nothing is set there. `children`: a <select> laid over the value, which opens
 * the phone's own list. Without it and `onClick` it cannot be set yet.
 */
export function SettingRow({ name, value, quiet, onClick, children }: { name: string; value: string; quiet?: boolean; onClick?: () => void; children?: ReactNode }) {
  return (
    <div className="setting-row">
      <span className="caps">{name}</span>
      {onClick ? (
        <button aria-label={`${name}: ${value}`} onClick={onClick}>
          {quiet ? <span className="muted">{value}</span> : <b>{value}</b>}
          <ChevronIcon />
        </button>
      ) : children ? (
        <span className="picked">
          <b>{value}</b>
          <ChevronIcon />
          {children}
        </span>
      ) : (
        <span className="not-yet">{value}</span>
      )}
    </div>
  );
}
