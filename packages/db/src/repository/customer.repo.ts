import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import type { dbClient } from "@kan/db/client";
import type { CardPriority, CustomerStatus } from "@kan/db/schema";
import {
  customerAttachments,
  customers,
  customerSections,
} from "@kan/db/schema";
import { generateUID } from "@kan/shared/utils";

export interface CustomerFields {
  name: string;
  code: string | null;
  status: CustomerStatus;
  priority: CardPriority | null;
  emails: string[];
  startDate: string | null;
  endDate: string | null;
  notes: string | null;
}

export interface CustomerSectionFields {
  title: string;
  content: string | null;
}

export interface CustomerImportItem extends CustomerFields {
  clickupId: string | null;
  createdAt: Date | null;
  sections: CustomerSectionFields[];
}

const activeCustomer = (customerId: number) =>
  and(eq(customers.id, customerId), isNull(customers.deletedAt));

export const getAllByWorkspaceId = (db: dbClient, workspaceId: number) => {
  return db.query.customers.findMany({
    columns: {
      publicId: true,
      name: true,
      code: true,
      status: true,
      index: true,
      priority: true,
      emails: true,
      startDate: true,
      endDate: true,
      notes: true,
      createdAt: true,
      updatedAt: true,
    },
    with: {
      sections: {
        columns: { publicId: true },
        where: isNull(customerSections.deletedAt),
      },
      attachments: {
        columns: { publicId: true },
        where: isNull(customerAttachments.deletedAt),
      },
    },
    where: and(
      eq(customers.workspaceId, workspaceId),
      isNull(customers.deletedAt),
    ),
    orderBy: [asc(customers.status), asc(customers.index), asc(customers.id)],
  });
};

export const getClickupIdsByWorkspaceId = async (
  db: dbClient,
  workspaceId: number,
) => {
  // Includes deleted customers, so that a re-run of the import does not
  // bring back customers that were deliberately removed.
  const rows = await db
    .select({ clickupId: customers.clickupId })
    .from(customers)
    .where(eq(customers.workspaceId, workspaceId));

  return rows.flatMap((row) => (row.clickupId ? [row.clickupId] : []));
};

export const getByPublicId = (db: dbClient, customerPublicId: string) => {
  return db.query.customers.findFirst({
    columns: {
      id: true,
      workspaceId: true,
      status: true,
    },
    where: and(
      eq(customers.publicId, customerPublicId),
      isNull(customers.deletedAt),
    ),
  });
};

export const getDetailByPublicId = (db: dbClient, customerPublicId: string) => {
  return db.query.customers.findFirst({
    columns: {
      publicId: true,
      name: true,
      code: true,
      status: true,
      index: true,
      priority: true,
      emails: true,
      startDate: true,
      endDate: true,
      notes: true,
      createdAt: true,
      updatedAt: true,
    },
    with: {
      sections: {
        columns: {
          id: true,
          publicId: true,
          title: true,
          content: true,
          index: true,
        },
        where: isNull(customerSections.deletedAt),
        orderBy: [asc(customerSections.index), asc(customerSections.id)],
      },
      attachments: {
        columns: {
          publicId: true,
          sectionId: true,
          originalFilename: true,
          contentType: true,
          size: true,
          s3Key: true,
          createdAt: true,
        },
        where: isNull(customerAttachments.deletedAt),
        orderBy: [
          asc(customerAttachments.createdAt),
          asc(customerAttachments.id),
        ],
      },
    },
    where: and(
      eq(customers.publicId, customerPublicId),
      isNull(customers.deletedAt),
    ),
  });
};

const getNextIndex = async (
  db: dbClient,
  workspaceId: number,
  status: CustomerStatus,
) => {
  const [row] = await db
    .select({ max: sql<number | null>`max(${customers.index})` })
    .from(customers)
    .where(
      and(
        eq(customers.workspaceId, workspaceId),
        eq(customers.status, status),
        isNull(customers.deletedAt),
      ),
    );

  return row?.max == null ? 0 : Number(row.max) + 1;
};

export const create = async (
  db: dbClient,
  args: { workspaceId: number; createdBy: string; fields: CustomerFields },
) => {
  return db.transaction(async (tx) => {
    const index = await getNextIndex(
      tx as unknown as dbClient,
      args.workspaceId,
      args.fields.status,
    );

    const [result] = await tx
      .insert(customers)
      .values({
        ...args.fields,
        publicId: generateUID(),
        workspaceId: args.workspaceId,
        createdBy: args.createdBy,
        index,
      })
      .returning({ publicId: customers.publicId });

    return result;
  });
};

/**
 * Inserts customers (with their sections) in one transaction. Items are
 * appended to the end of their status column in the given order.
 */
export const importMany = async (
  db: dbClient,
  args: {
    workspaceId: number;
    createdBy: string;
    items: CustomerImportItem[];
  },
) => {
  if (args.items.length === 0) return [];

  return db.transaction(async (tx) => {
    const nextIndex = new Map<CustomerStatus, number>();
    const created: { publicId: string }[] = [];

    for (const item of args.items) {
      const { sections, createdAt, ...fields } = item;

      const index =
        nextIndex.get(fields.status) ??
        (await getNextIndex(
          tx as unknown as dbClient,
          args.workspaceId,
          fields.status,
        ));
      nextIndex.set(fields.status, index + 1);

      const [customer] = await tx
        .insert(customers)
        .values({
          ...fields,
          publicId: generateUID(),
          workspaceId: args.workspaceId,
          createdBy: args.createdBy,
          index,
          ...(createdAt ? { createdAt } : {}),
        })
        .returning({ id: customers.id, publicId: customers.publicId });

      if (!customer) throw new Error("Failed to insert customer");

      if (sections.length > 0) {
        await tx.insert(customerSections).values(
          sections.map((section, sectionIndex) => ({
            ...section,
            publicId: generateUID(),
            customerId: customer.id,
            createdBy: args.createdBy,
            index: sectionIndex,
          })),
        );
      }

      created.push({ publicId: customer.publicId });
    }

    return created;
  });
};

export const update = async (
  db: dbClient,
  customerId: number,
  input: Partial<Omit<CustomerFields, "status">>,
) => {
  const [result] = await db
    .update(customers)
    .set({ ...input, updatedAt: new Date() })
    .where(activeCustomer(customerId))
    .returning({ publicId: customers.publicId });

  return result;
};

/**
 * Moves a customer to `status` at position `index`, keeping the indices of
 * both the source and the target column sequential.
 */
export const move = async (
  db: dbClient,
  args: {
    customerId: number;
    workspaceId: number;
    fromStatus: CustomerStatus;
    toStatus: CustomerStatus;
    index: number;
  },
) => {
  return db.transaction(async (tx) => {
    const columnIds = async (status: CustomerStatus) => {
      const rows = await tx
        .select({ id: customers.id })
        .from(customers)
        .where(
          and(
            eq(customers.workspaceId, args.workspaceId),
            eq(customers.status, status),
            isNull(customers.deletedAt),
          ),
        )
        .orderBy(asc(customers.index), asc(customers.id));
      return rows.map((row) => row.id).filter((id) => id !== args.customerId);
    };

    const target = await columnIds(args.toStatus);
    const position = Math.max(0, Math.min(args.index, target.length));
    target.splice(position, 0, args.customerId);

    const reindex = async (ids: number[]) => {
      if (ids.length === 0) return;
      const cases = sql.join(
        ids.map((id, i) => sql`when ${customers.id} = ${id} then ${i}`),
        sql` `,
      );
      await tx
        .update(customers)
        .set({ index: sql`(case ${cases} end)::integer` })
        .where(inArray(customers.id, ids));
    };

    const [result] = await tx
      .update(customers)
      .set({ status: args.toStatus, updatedAt: new Date() })
      .where(activeCustomer(args.customerId))
      .returning({ publicId: customers.publicId });

    await reindex(target);
    if (args.fromStatus !== args.toStatus)
      await reindex(await columnIds(args.fromStatus));

    return result;
  });
};

export const softDelete = async (
  db: dbClient,
  args: { customerId: number; deletedBy: string },
) => {
  const [result] = await db
    .update(customers)
    .set({ deletedAt: new Date(), deletedBy: args.deletedBy })
    .where(activeCustomer(args.customerId))
    .returning({ publicId: customers.publicId });

  return result;
};

// ─── Sections ────────────────────────────────────────────────

export const getSectionByPublicId = (db: dbClient, sectionPublicId: string) => {
  return db.query.customerSections.findFirst({
    columns: { id: true },
    with: {
      customer: {
        columns: { id: true, workspaceId: true, deletedAt: true },
      },
    },
    where: and(
      eq(customerSections.publicId, sectionPublicId),
      isNull(customerSections.deletedAt),
    ),
  });
};

export const createSection = async (
  db: dbClient,
  args: {
    customerId: number;
    createdBy: string;
    fields: CustomerSectionFields;
  },
) => {
  const [row] = await db
    .select({ max: sql<number | null>`max(${customerSections.index})` })
    .from(customerSections)
    .where(
      and(
        eq(customerSections.customerId, args.customerId),
        isNull(customerSections.deletedAt),
      ),
    );

  const [result] = await db
    .insert(customerSections)
    .values({
      ...args.fields,
      publicId: generateUID(),
      customerId: args.customerId,
      createdBy: args.createdBy,
      index: row?.max == null ? 0 : Number(row.max) + 1,
    })
    .returning({ publicId: customerSections.publicId });

  return result;
};

export const updateSection = async (
  db: dbClient,
  sectionId: number,
  input: Partial<CustomerSectionFields>,
) => {
  const [result] = await db
    .update(customerSections)
    .set({ ...input, updatedAt: new Date() })
    .where(
      and(
        eq(customerSections.id, sectionId),
        isNull(customerSections.deletedAt),
      ),
    )
    .returning({ publicId: customerSections.publicId });

  return result;
};

export const softDeleteSection = async (db: dbClient, sectionId: number) => {
  return db.transaction(async (tx) => {
    const deletedAt = new Date();
    const [result] = await tx
      .update(customerSections)
      .set({ deletedAt })
      .where(
        and(
          eq(customerSections.id, sectionId),
          isNull(customerSections.deletedAt),
        ),
      )
      .returning({ publicId: customerSections.publicId });

    // Files of a deleted section go with it
    await tx
      .update(customerAttachments)
      .set({ deletedAt })
      .where(
        and(
          eq(customerAttachments.sectionId, sectionId),
          isNull(customerAttachments.deletedAt),
        ),
      );

    return result;
  });
};

// ─── Attachments ─────────────────────────────────────────────

export const createAttachment = async (
  db: dbClient,
  args: {
    customerId: number;
    sectionId: number | null;
    filename: string;
    originalFilename: string;
    contentType: string;
    size: number;
    s3Key: string;
    createdBy: string;
  },
) => {
  const [result] = await db
    .insert(customerAttachments)
    .values({ ...args, publicId: generateUID() })
    .returning({
      publicId: customerAttachments.publicId,
      originalFilename: customerAttachments.originalFilename,
    });

  return result;
};

export const getAttachmentByPublicId = (
  db: dbClient,
  attachmentPublicId: string,
) => {
  return db.query.customerAttachments.findFirst({
    columns: { id: true, s3Key: true },
    with: {
      customer: {
        columns: { id: true, workspaceId: true, deletedAt: true },
      },
    },
    where: and(
      eq(customerAttachments.publicId, attachmentPublicId),
      isNull(customerAttachments.deletedAt),
    ),
  });
};

export const softDeleteAttachment = async (
  db: dbClient,
  attachmentId: number,
) => {
  const [result] = await db
    .update(customerAttachments)
    .set({ deletedAt: new Date() })
    .where(
      and(
        eq(customerAttachments.id, attachmentId),
        isNull(customerAttachments.deletedAt),
      ),
    )
    .returning({ publicId: customerAttachments.publicId });

  return result;
};
