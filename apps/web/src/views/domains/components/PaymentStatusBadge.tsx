import { t } from "@lingui/core/macro";
import { twMerge } from "tailwind-merge";

import type { DomainPaymentStatus } from "../utils";

export const PAYMENT_STATUSES: DomainPaymentStatus[] = [
  "paid",
  "requested",
  "cancelling",
];

export const paymentStatusLabel = (status: DomainPaymentStatus) => {
  switch (status) {
    case "paid":
      return t`Paid`;
    case "requested":
      return t`Requested`;
    case "cancelling":
      return t`Not approved – to be cancelled`;
  }
};

const STATUS_CLASSES: Record<DomainPaymentStatus, string> = {
  paid: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  requested:
    "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  cancelling: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
};

export function PaymentStatusBadge({
  status,
}: {
  status: DomainPaymentStatus | null;
}) {
  if (!status)
    return <span className="text-light-800 dark:text-dark-800">—</span>;

  return (
    <span
      className={twMerge(
        "inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
        STATUS_CLASSES[status],
      )}
    >
      {paymentStatusLabel(status)}
    </span>
  );
}
