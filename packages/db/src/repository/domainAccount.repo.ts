import { and, asc, eq, isNull, sql } from "drizzle-orm";

import type { dbClient } from "@kan/db/client";
import type { DomainPaymentStatus } from "@kan/db/schema";
import { domainAccounts } from "@kan/db/schema";
import { generateUID } from "@kan/shared/utils";

export interface DomainAccountFields {
  name: string;
  url: string | null;
  domainExpiresAt: string | null;
  domainProvider: string | null;
  hostingProvider: string | null;
  mailProvider: string | null;
  renewalDate: string | null;
  price: number | null;
  cost: number | null;
  paymentStatus: DomainPaymentStatus | null;
  notes: string | null;
}

export const getAllByWorkspaceId = (db: dbClient, workspaceId: number) => {
  return db.query.domainAccounts.findMany({
    columns: {
      publicId: true,
      name: true,
      url: true,
      domainExpiresAt: true,
      domainProvider: true,
      hostingProvider: true,
      mailProvider: true,
      renewalDate: true,
      price: true,
      cost: true,
      paymentStatus: true,
      notes: true,
      createdAt: true,
      updatedAt: true,
    },
    where: and(
      eq(domainAccounts.workspaceId, workspaceId),
      isNull(domainAccounts.deletedAt),
    ),
    orderBy: [
      sql`${domainAccounts.renewalDate} asc nulls last`,
      asc(domainAccounts.name),
      asc(domainAccounts.id),
    ],
  });
};

export const getByPublicId = (db: dbClient, domainAccountPublicId: string) => {
  return db.query.domainAccounts.findFirst({
    columns: {
      id: true,
      workspaceId: true,
    },
    where: and(
      eq(domainAccounts.publicId, domainAccountPublicId),
      isNull(domainAccounts.deletedAt),
    ),
  });
};

export const createMany = async (
  db: dbClient,
  args: {
    workspaceId: number;
    createdBy: string;
    items: DomainAccountFields[];
  },
) => {
  if (args.items.length === 0) return [];

  return db
    .insert(domainAccounts)
    .values(
      args.items.map((item) => ({
        ...item,
        publicId: generateUID(),
        workspaceId: args.workspaceId,
        createdBy: args.createdBy,
      })),
    )
    .returning({ publicId: domainAccounts.publicId });
};

export const update = async (
  db: dbClient,
  domainAccountId: number,
  input: Partial<DomainAccountFields>,
) => {
  const [result] = await db
    .update(domainAccounts)
    .set({ ...input, updatedAt: new Date() })
    .where(
      and(
        eq(domainAccounts.id, domainAccountId),
        isNull(domainAccounts.deletedAt),
      ),
    )
    .returning({ publicId: domainAccounts.publicId });

  return result;
};

export const softDelete = async (
  db: dbClient,
  args: { domainAccountId: number; deletedBy: string },
) => {
  const [result] = await db
    .update(domainAccounts)
    .set({ deletedAt: new Date(), deletedBy: args.deletedBy })
    .where(
      and(
        eq(domainAccounts.id, args.domainAccountId),
        isNull(domainAccounts.deletedAt),
      ),
    )
    .returning({ publicId: domainAccounts.publicId });

  return result;
};
