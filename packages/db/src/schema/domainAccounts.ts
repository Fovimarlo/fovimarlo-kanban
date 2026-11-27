import {
  bigint,
  bigserial,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import type { DomainPaymentStatus } from "@kan/shared/constants";

import { users } from "./users";
import { workspaces } from "./workspaces";

export { domainPaymentStatuses } from "@kan/shared/constants";
export type { DomainPaymentStatus } from "@kan/shared/constants";

/**
 * Client domain / hosting accounts managed by the workspace (admin only).
 * Prices are stored as whole Turkish lira.
 */
export const domainAccounts = pgTable(
  "domain_account",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    publicId: varchar("publicId", { length: 12 }).notNull().unique(),
    workspaceId: bigint("workspaceId", { mode: "number" })
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    url: varchar("url", { length: 2048 }),
    // Domain registration expiry date ("YYYY-MM-DD")
    domainExpiresAt: date("domainExpiresAt", { mode: "string" }),
    // Where the domain is registered (e.g. Hostinger, Natro, "not with us")
    domainProvider: varchar("domainProvider", { length: 100 }),
    // Where the site is hosted (e.g. Hostinger, Vercel, Custom Server)
    hostingProvider: varchar("hostingProvider", { length: 100 }),
    // Where e-mail is hosted
    mailProvider: varchar("mailProvider", { length: 100 }),
    // Next service renewal / billing date ("YYYY-MM-DD")
    renewalDate: date("renewalDate", { mode: "string" }),
    price: integer("price"),
    cost: integer("cost"),
    paymentStatus: varchar("paymentStatus", {
      length: 32,
    }).$type<DomainPaymentStatus>(),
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
  (table) => [index("domain_account_workspace_idx").on(table.workspaceId)],
).enableRLS();
