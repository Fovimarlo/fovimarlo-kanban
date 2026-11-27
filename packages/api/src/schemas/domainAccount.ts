import { z } from "zod";

import { domainPaymentStatuses } from "@kan/db/schema";

export const domainPaymentStatusSchema = z.enum(domainPaymentStatuses);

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
