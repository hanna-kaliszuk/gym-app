import { ChevronIcon } from '../../components';

/**
 * A name in small capitals and its value. Only the value with its arrow is the button: only it moves
 * when pressed. `quiet`: nothing is set there. Without `onClick` it cannot be set yet.
 */
export function SettingRow({ name, value, quiet, onClick }: { name: string; value: string; quiet?: boolean; onClick?: () => void }) {
  return (
    <div className="setting-row">
      <span className="caps">{name}</span>
      {onClick ? (
        <button aria-label={`${name}: ${value}`} onClick={onClick}>
          {quiet ? <span className="muted">{value}</span> : <b>{value}</b>}
          <ChevronIcon />
        </button>
      ) : (
        <span className="not-yet">{value}</span>
      )}
    </div>
  );
}
