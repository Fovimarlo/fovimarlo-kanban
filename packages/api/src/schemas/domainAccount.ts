import { z } from "zod";

import type { DomainPaymentStatus } from "@kan/shared/constants";

// Listed here (type-checked against the shared constant) rather than imported,
// so router tests that mock "@kan/shared/constants" keep working.
const DOMAIN_PAYMENT_STATUSES = [
  "paid",
  "requested",
  "cancelling",
] as const satisfies readonly DomainPaymentStatus[];

export const domainPaymentStatusSchema = z.enum(DOMAIN_PAYMENT_STATUSES);

// ─── domainAccount.list ──────────────────────────────────────
export const domainAccountListItemSchema = z.object({
  publicId: z.string(),
  name: z.string(),
  url: z.string().nullable(),
  domainExpiresAt: z.string().nullable(),
  domainProvider: z.string().nullable(),
  hostingProvider: z.string().nullable(),
  mailProvider: z.string().nullable(),
  renewalDate: z.string().nullable(),
  price: z.number().nullable(),
  cost: z.number().nullable(),
  paymentStatus: domainPaymentStatusSchema.nullable(),
  notes: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date().nullable(),
});

// ─── domainAccount.create / update / delete ──────────────────
export const domainAccountMutationResponseSchema = z.object({
  publicId: z.string(),
});

// ─── domainAccount.import ────────────────────────────────────
export const domainAccountImportResponseSchema = z.object({
  created: z.number(),
  skipped: z.number(),
});
