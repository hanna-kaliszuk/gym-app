import { ARCHIVE_ORDERS, PLAN_ORDERS, type ArchiveOrder, type PlanOrder } from '../core';

/** Lists with an order of their own: „Wszystkie plany”, and the tabs of „Archiwum”. */
interface Orders {
  'plan-order': PlanOrder;
  'archive-order-plans': ArchiveOrder;
  'archive-order-exercises': ArchiveOrder;
  'archive-order-activities': ArchiveOrder;
}

/** The chosen order of a list, kept on this phone; it is about the look, so not in backups. */
export function storedOrder<L extends keyof Orders>(list: L, fallback: Orders[L]): Orders[L] {
  const known: readonly string[] = list === 'plan-order' ? PLAN_ORDERS : ARCHIVE_ORDERS;
  try {
    const saved = localStorage.getItem(list);
    return saved !== null && known.includes(saved) ? (saved as Orders[L]) : fallback;
  } catch {
    return fallback; // private mode
  }
}

export function saveOrder<L extends keyof Orders>(list: L, order: Orders[L]) {
  try {
    localStorage.setItem(list, order);
  } catch {
    /* private mode */
  }
}
