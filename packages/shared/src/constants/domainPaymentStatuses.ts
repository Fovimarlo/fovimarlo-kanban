export const domainPaymentStatuses = [
  "paid",
  "requested",
  "cancelling",
] as const;
export type DomainPaymentStatus = (typeof domainPaymentStatuses)[number];
