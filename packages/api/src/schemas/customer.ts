import { z } from "zod";

import type { CardPriority, CustomerStatus } from "@kan/shared/constants";

// Listed here (type-checked against the shared constants) rather than imported,
// so router tests that mock "@kan/shared/constants" keep working.
const CUSTOMER_STATUSES = [
  "intro",
  "active",
  "one_off",
  "passive",
  "completed",
] as const satisfies readonly CustomerStatus[];

const CUSTOMER_PRIORITIES = [
  "low",
  "medium",
  "high",
] as const satisfies readonly CardPriority[];

export const customerStatusSchema = z.enum(CUSTOMER_STATUSES);
export const customerPrioritySchema = z.enum(CUSTOMER_PRIORITIES);

// ─── customer.list ───────────────────────────────────────────
export const customerListItemSchema = z.object({
  publicId: z.string(),
  name: z.string(),
  code: z.string().nullable(),
  status: customerStatusSchema,
  index: z.number(),
  priority: customerPrioritySchema.nullable(),
  emails: z.array(z.string()),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  notes: z.string().nullable(),
  sectionCount: z.number(),
  attachmentCount: z.number(),
  createdAt: z.date(),
  updatedAt: z.date().nullable(),
});

// ─── customer.byId ───────────────────────────────────────────
export const customerAttachmentSchema = z.object({
  publicId: z.string(),
  originalFilename: z.string(),
  contentType: z.string(),
  size: z.number(),
  // Presigned download URL; null when storage is not configured
  url: z.string().nullable(),
  createdAt: z.date(),
});

export const customerSectionSchema = z.object({
  publicId: z.string(),
  title: z.string(),
  content: z.string().nullable(),
  index: z.number(),
  attachments: z.array(customerAttachmentSchema),
});

export const customerDetailSchema = customerListItemSchema
  .omit({ sectionCount: true, attachmentCount: true })
  .extend({
    sections: z.array(customerSectionSchema),
    // Files that do not belong to a section
    attachments: z.array(customerAttachmentSchema),
  });

// ─── mutations ───────────────────────────────────────────────
export const customerMutationResponseSchema = z.object({
  publicId: z.string(),
});

export const customerImportResponseSchema = z.object({
  created: z.number(),
  skipped: z.number(),
});
