import { vi } from 'vitest';
import type { Session } from '../src/core/db/types';

/*
 * Runs the component of the active workout without a browser: its own hooks are replaced by plain
 * values and only the component itself is called, so what it hands to its parts (the table, the
 * main button, "Więcej") can be read. Needed only until its rules are in the core.
 */

const ui = vi.hoisted(() => ({
  now: 0,
  state: [] as unknown[],
  stateAt: 0,
  queries: new Map<string, unknown>(),
  loading: [] as Promise<void>[],
  queryAt: 0,
}));

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useState: (first: unknown) => {
    const i = ui.stateAt++;
    if (!(i in ui.state)) ui.state[i] = first;
    return [ui.state[i], (value: unknown) => void (ui.state[i] = value)];
  },
}));
vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: (query: () => Promise<unknown>, deps: unknown[]) => {
    const key = JSON.stringify([ui.queryAt++, deps]);
    if (!ui.queries.has(key)) ui.loading.push(query().then((result) => void ui.queries.set(key, result)));
    return ui.queries.get(key);
  },
}));
vi.mock('../src/ui/hooks', () => ({ useNow: () => ui.now, useWakeLock: () => {}, useKeyboardHeight: () => 0 }));

export interface Part {
  type: string;
  props: Record<string, any>;
}

function partsOf(node: unknown): Part[] {
  if (Array.isArray(node)) return node.flatMap(partsOf);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const { type, props } = node as { type: unknown; props: Record<string, unknown> };
  return [{ type: typeof type === 'function' ? type.name : String(type), props }, ...partsOf(props.children)];
}

/** Closes the windows and forgets what was typed, like opening the app again. */
export function reopenApp(): void {
  ui.state = [];
}

/** Everything on the screen, from the outside in, with all data loaded. */
export async function render(session: Session, now: number): Promise<Part[]> {
  const { ActiveWorkout } = await import('../src/ui/screens/workout/ActiveWorkout');
  ui.now = now;
  ui.queries.clear();
  for (;;) {
    ui.stateAt = 0;
    ui.queryAt = 0;
    ui.loading = [];
    const tree = ActiveWorkout({ session, onFinished: () => {} });
    if (ui.loading.length === 0) return partsOf(tree);
    await Promise.all(ui.loading);
  }
}

export const textOf = (node: unknown): string =>
  Array.isArray(node)
    ? node.map(textOf).join('')
    : typeof node === 'string' || typeof node === 'number'
      ? String(node)
      : node && typeof node === 'object' && 'props' in node
        ? textOf((node as { props: { children?: unknown } }).props.children)
        : '';
