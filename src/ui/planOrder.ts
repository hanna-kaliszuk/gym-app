import { PLAN_ORDERS, type PlanOrder } from '../core';

/** Lists with an order of their own: „Wszystkie plany”, and the tabs of „Archiwum”. */
export type OrderedList = 'plan-order' | 'archive-order-plans' | 'archive-order-exercises' | 'archive-order-activities';

/** The chosen order of a list, kept on this phone; it is about the look, so not in backups. */
export function storedOrder(list: OrderedList, fallback: PlanOrder): PlanOrder {
  try {
    const saved = localStorage.getItem(list);
    return PLAN_ORDERS.find((o) => o === saved) ?? fallback;
  } catch {
    return fallback; // private mode
  }
}

export function saveOrder(list: OrderedList, order: PlanOrder) {
  try {
    localStorage.setItem(list, order);
  } catch {
    /* private mode */
  }
}
