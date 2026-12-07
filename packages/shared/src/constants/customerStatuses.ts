/**
 * Columns of the customers kanban, in display order.
 * Mirrors the statuses of the ClickUp "Müşteriler" list the data came from.
 */
export const customerStatuses = [
  "intro",
  "active",
  "one_off",
  "passive",
  "completed",
] as const;

export type CustomerStatus = (typeof customerStatuses)[number];
