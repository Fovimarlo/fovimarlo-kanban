import { t } from "@lingui/core/macro";

import type { CustomerStatus } from "@kan/shared/constants";
import { customerStatuses } from "@kan/shared/constants";

export const CUSTOMER_STATUSES: readonly CustomerStatus[] = customerStatuses;

export const customerStatusLabel = (status: CustomerStatus) => {
  switch (status) {
    case "intro":
      return t`First meeting / On hold`;
    case "active":
      return t`Active`;
    case "one_off":
      return t`One-off`;
    case "passive":
      return t`Passive`;
    case "completed":
      return t`Completed`;
  }
};

/** Dot colour of each column, taken from the original ClickUp statuses. */
export const CUSTOMER_STATUS_COLOURS: Record<CustomerStatus, string> = {
  intro: "#f8ae00",
  active: "#008844",
  one_off: "#e16b16",
  passive: "#d33d44",
  completed: "#6b7280",
};
