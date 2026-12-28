import { PLAN_ORDERS, type PlanOrder } from '../core';

/** The order of the list of plans, kept on this phone; it is about the look, so not in backups. */
const KEY = 'plan-order';

export function storedPlanOrder(): PlanOrder {
  try {
    const saved = localStorage.getItem(KEY);
    return PLAN_ORDERS.find((o) => o === saved) ?? 'days';
  } catch {
    return 'days'; // private mode
  }
}

export function savePlanOrder(order: PlanOrder) {
  try {
    localStorage.setItem(KEY, order);
  } catch {
    /* private mode */
  }
}
