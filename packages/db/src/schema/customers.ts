import { relations } from "drizzle-orm";
import {
  bigint,
  bigserial,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import type { CardPriority, CustomerStatus } from "@kan/shared/constants";

import { users } from "./users";
import { workspaces } from "./workspaces";

export { customerStatuses } from "@kan/shared/constants";
export type { CustomerStatus } from "@kan/shared/constants";

/**
 * Agency customers managed by the workspace (admin only), shown as a kanban
 * grouped by `status` and ordered by `index` within each status.
 */
export const customers = pgTable(
  "customer",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    publicId: varchar("publicId", { length: 12 }).notNull().unique(),
    workspaceId: bigint("workspaceId", { mode: "number" })
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    // ID of the ClickUp task this customer was imported from (used to skip re-imports)
    clickupId: varchar("clickupId", { length: 32 }),
    name: varchar("name", { length: 255 }).notNull(),
    // Internal customer code (e.g. "170")
    code: varchar("code", { length: 32 }),
    status: varchar("status", { length: 32 }).$type<CustomerStatus>().notNull(),
    index: integer("index").notNull().default(0),
    priority: varchar("priority", { length: 16 }).$type<CardPriority>(),
    emails: text("emails").array().notNull().default([]),
    // Engagement start / end dates ("YYYY-MM-DD")
    startDate: date("startDate", { mode: "string" }),
    endDate: date("endDate", { mode: "string" }),
    notes: text("notes"),
    createdBy: uuid("createdBy").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt"),
    deletedAt: timestamp("deletedAt"),
    deletedBy: uuid("deletedBy").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("customer_workspace_idx").on(table.workspaceId),
    uniqueIndex("customer_workspace_clickup_idx").on(
      table.workspaceId,
      table.clickupId,
    ),
  ],
).enableRLS();

/**
 * Free-text information blocks of a customer, e.g. "Fatura Bilgileri",
 * "Şifreler ve Mailler", "Banka Bilgileri".
 */
export const customerSections = pgTable(
  "customer_section",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    publicId: varchar("publicId", { length: 12 }).notNull().unique(),
    customerId: bigint("customerId", { mode: "number" })
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    content: text("content"),
    index: integer("index").notNull().default(0),
    createdBy: uuid("createdBy").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt"),
    deletedAt: timestamp("deletedAt"),
  },
  (table) => [index("customer_section_customer_idx").on(table.customerId)],
).enableRLS();

export const customersRelations = relations(customers, ({ many }) => ({
  sections: many(customerSections),
}));

export const customerSectionsRelations = relations(
  customerSections,
  ({ one }) => ({
    customer: one(customers, {
      fields: [customerSections.customerId],
      references: [customers.id],
    }),
  }),
);
