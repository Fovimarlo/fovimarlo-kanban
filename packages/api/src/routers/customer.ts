import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { dbClient } from "@kan/db/client";
import * as customerRepo from "@kan/db/repository/customer.repo";
import * as permissionRepo from "@kan/db/repository/permission.repo";
import * as workspaceRepo from "@kan/db/repository/workspace.repo";
import { createLogger } from "@kan/logger";
import { deleteObject, generateAttachmentUrl } from "@kan/shared/utils";

import {
  customerDetailSchema,
  customerImportResponseSchema,
  customerListItemSchema,
  customerMutationResponseSchema,
  customerPrioritySchema,
  customerStatusSchema,
} from "../schemas";
import { createTRPCRouter, protectedProcedure } from "../trpc";

const log = createLogger("customer");

const MAX_IMPORT_ROWS = 1000;
const MAX_SECTIONS = 50;
const MAX_EMAILS = 20;

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), {
    message: "Invalid date",
  });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((value) => (value === "" ? null : value));

const customerFieldsSchema = z.object({
  name: z.string().trim().min(1).max(255),
  code: optionalText(32),
  status: customerStatusSchema,
  priority: customerPrioritySchema.nullable(),
  emails: z
    .array(z.string().trim().email().max(320))
    .max(MAX_EMAILS)
    .transform((emails) => [...new Set(emails)]),
  startDate: dateSchema.nullable(),
  endDate: dateSchema.nullable(),
  notes: optionalText(20000),
});

const sectionFieldsSchema = z.object({
  title: z.string().trim().min(1).max(255),
  content: optionalText(50000),
});

const importItemSchema = customerFieldsSchema.extend({
  clickupId: z.string().trim().min(1).max(32).nullable(),
  createdAt: z.coerce.date().nullable(),
  sections: z.array(sectionFieldsSchema).max(MAX_SECTIONS),
});

const requireUserId = (userId: string | undefined) => {
  if (!userId)
    throw new TRPCError({
      message: `User not authenticated`,
      code: "UNAUTHORIZED",
    });
  return userId;
};

/** Customers are visible to workspace admins only. */
const assertAdmin = async (
  db: dbClient,
  userId: string,
  workspaceId: number,
) => {
  const member = await permissionRepo.getMemberWithRole(
    db,
    userId,
    workspaceId,
  );

  if (!member)
    throw new TRPCError({
      message: `You do not have access to this workspace`,
      code: "FORBIDDEN",
    });

  if (member.role !== "admin")
    throw new TRPCError({
      message: `Only workspace admins can manage customers`,
      code: "FORBIDDEN",
    });

  return member;
};

const getAdminWorkspace = async (
  db: dbClient,
  userId: string,
  workspacePublicId: string,
) => {
  const workspace = await workspaceRepo.getByPublicId(db, workspacePublicId);

  if (!workspace)
    throw new TRPCError({
      message: `Workspace with public ID ${workspacePublicId} not found`,
      code: "NOT_FOUND",
    });

  await assertAdmin(db, userId, workspace.id);
  return workspace;
};

const customerNotFound = (customerPublicId: string) =>
  new TRPCError({
    message: `Customer with public ID ${customerPublicId} not found`,
    code: "NOT_FOUND",
  });

const getAdminCustomer = async (
  db: dbClient,
  userId: string,
  customerPublicId: string,
) => {
  const customer = await customerRepo.getByPublicId(db, customerPublicId);
  if (!customer) throw customerNotFound(customerPublicId);

  await assertAdmin(db, userId, customer.workspaceId);
  return customer;
};

const getAdminSection = async (
  db: dbClient,
  userId: string,
  sectionPublicId: string,
) => {
  const section = await customerRepo.getSectionByPublicId(db, sectionPublicId);

  if (!section || section.customer.deletedAt)
    throw new TRPCError({
      message: `Section with public ID ${sectionPublicId} not found`,
      code: "NOT_FOUND",
    });

  await assertAdmin(db, userId, section.customer.workspaceId);
  return section;
};

const failed = (action: string) =>
  new TRPCError({
    message: `Failed to ${action}`,
    code: "INTERNAL_SERVER_ERROR",
  });

export const customerRouter = createTRPCRouter({
  list: protectedProcedure
    .meta({
      openapi: {
        summary: "List customers",
        method: "GET",
        path: "/workspaces/{workspacePublicId}/customers",
        description: "Lists the customers of a workspace (admins only)",
        tags: ["Customers"],
        protect: true,
      },
    })
    .input(z.object({ workspacePublicId: z.string().min(12) }))
    .output(z.array(customerListItemSchema))
    .query(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const workspace = await getAdminWorkspace(
        ctx.db,
        userId,
        input.workspacePublicId,
      );

      const customers = await customerRepo.getAllByWorkspaceId(
        ctx.db,
        workspace.id,
      );

      return customers.map(({ sections, attachments, ...customer }) => ({
        ...customer,
        sectionCount: sections.length,
        attachmentCount: attachments.length,
      }));
    }),
  byId: protectedProcedure
    .meta({
      openapi: {
        summary: "Get a customer",
        method: "GET",
        path: "/customers/{customerPublicId}",
        description: "Gets a customer with its sections (admins only)",
        tags: ["Customers"],
        protect: true,
      },
    })
    .input(z.object({ customerPublicId: z.string().min(12) }))
    .output(customerDetailSchema)
    .query(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      await getAdminCustomer(ctx.db, userId, input.customerPublicId);

      const customer = await customerRepo.getDetailByPublicId(
        ctx.db,
        input.customerPublicId,
      );
      if (!customer) throw customerNotFound(input.customerPublicId);

      const { sections, attachments, ...fields } = customer;
      const withUrls = await Promise.all(
        attachments.map(async ({ s3Key, ...attachment }) => ({
          ...attachment,
          url: await generateAttachmentUrl(s3Key),
        })),
      );
      const sectionIds = new Set(sections.map((section) => section.id));
      const toOutput = (
        items: typeof withUrls,
      ): Omit<(typeof withUrls)[number], "sectionId">[] =>
        items.map(({ sectionId: _sectionId, ...attachment }) => attachment);

      return {
        ...fields,
        sections: sections.map(({ id, ...section }) => ({
          ...section,
          attachments: toOutput(
            withUrls.filter((attachment) => attachment.sectionId === id),
          ),
        })),
        attachments: toOutput(
          withUrls.filter(
            (attachment) =>
              attachment.sectionId == null ||
              !sectionIds.has(attachment.sectionId),
          ),
        ),
      };
    }),
  create: protectedProcedure
    .meta({
      openapi: {
        summary: "Create a customer",
        method: "POST",
        path: "/customers",
        description:
          "Adds a customer to the end of its status column (admins only)",
        tags: ["Customers"],
        protect: true,
      },
    })
    .input(
      customerFieldsSchema.extend({ workspacePublicId: z.string().min(12) }),
    )
    .output(customerMutationResponseSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const { workspacePublicId, ...fields } = input;
      const workspace = await getAdminWorkspace(
        ctx.db,
        userId,
        workspacePublicId,
      );

      const result = await customerRepo.create(ctx.db, {
        workspaceId: workspace.id,
        createdBy: userId,
        fields,
      });
      if (!result) throw failed("create customer");

      return result;
    }),
  import: protectedProcedure
    .meta({
      openapi: {
        summary: "Import customers",
        method: "POST",
        path: "/workspaces/{workspacePublicId}/customers/import",
        description:
          "Bulk-adds customers with their sections (admins only). Items whose ClickUp ID was imported before are skipped.",
        tags: ["Customers"],
        protect: true,
      },
    })
    .input(
      z.object({
        workspacePublicId: z.string().min(12),
        items: z.array(importItemSchema).min(1).max(MAX_IMPORT_ROWS),
      }),
    )
    .output(customerImportResponseSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const workspace = await getAdminWorkspace(
        ctx.db,
        userId,
        input.workspacePublicId,
      );

      const seen = new Set(
        await customerRepo.getClickupIdsByWorkspaceId(ctx.db, workspace.id),
      );
      const items = input.items.filter((item) => {
        if (!item.clickupId) return true;
        if (seen.has(item.clickupId)) return false;
        seen.add(item.clickupId);
        return true;
      });

      const created = await customerRepo.importMany(ctx.db, {
        workspaceId: workspace.id,
        createdBy: userId,
        items,
      });

      return {
        created: created.length,
        skipped: input.items.length - created.length,
      };
    }),
  update: protectedProcedure
    .meta({
      openapi: {
        summary: "Update a customer",
        method: "PUT",
        path: "/customers/{customerPublicId}",
        description:
          "Updates a customer's details (admins only). Use move to change its status.",
        tags: ["Customers"],
        protect: true,
      },
    })
    .input(
      customerFieldsSchema
        .omit({ status: true })
        .partial()
        .extend({ customerPublicId: z.string().min(12) }),
    )
    .output(customerMutationResponseSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const { customerPublicId, ...fields } = input;
      const customer = await getAdminCustomer(ctx.db, userId, customerPublicId);

      const result = await customerRepo.update(ctx.db, customer.id, fields);
      if (!result) throw failed("update customer");

      return result;
    }),
  move: protectedProcedure
    .meta({
      openapi: {
        summary: "Move a customer",
        method: "PUT",
        path: "/customers/{customerPublicId}/move",
        description:
          "Moves a customer to a status column and position (admins only)",
        tags: ["Customers"],
        protect: true,
      },
    })
    .input(
      z.object({
        customerPublicId: z.string().min(12),
        status: customerStatusSchema,
        index: z.number().int().min(0),
      }),
    )
    .output(customerMutationResponseSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const customer = await getAdminCustomer(
        ctx.db,
        userId,
        input.customerPublicId,
      );

      const result = await customerRepo.move(ctx.db, {
        customerId: customer.id,
        workspaceId: customer.workspaceId,
        fromStatus: customer.status,
        toStatus: input.status,
        index: input.index,
      });
      if (!result) throw failed("move customer");

      return result;
    }),
  delete: protectedProcedure
    .meta({
      openapi: {
        summary: "Delete a customer",
        method: "DELETE",
        path: "/customers/{customerPublicId}",
        description: "Deletes a customer (admins only)",
        tags: ["Customers"],
        protect: true,
      },
    })
    .input(z.object({ customerPublicId: z.string().min(12) }))
    .output(customerMutationResponseSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const customer = await getAdminCustomer(
        ctx.db,
        userId,
        input.customerPublicId,
      );

      const result = await customerRepo.softDelete(ctx.db, {
        customerId: customer.id,
        deletedBy: userId,
      });
      if (!result) throw failed("delete customer");

      return result;
    }),
  createSection: protectedProcedure
    .meta({
      openapi: {
        summary: "Add a customer section",
        method: "POST",
        path: "/customers/{customerPublicId}/sections",
        description: "Adds an information section to a customer (admins only)",
        tags: ["Customers"],
        protect: true,
      },
    })
    .input(sectionFieldsSchema.extend({ customerPublicId: z.string().min(12) }))
    .output(customerMutationResponseSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const { customerPublicId, ...fields } = input;
      const customer = await getAdminCustomer(ctx.db, userId, customerPublicId);

      const result = await customerRepo.createSection(ctx.db, {
        customerId: customer.id,
        createdBy: userId,
        fields,
      });
      if (!result) throw failed("create section");

      return result;
    }),
  updateSection: protectedProcedure
    .meta({
      openapi: {
        summary: "Update a customer section",
        method: "PUT",
        path: "/customer-sections/{sectionPublicId}",
        description: "Updates a customer information section (admins only)",
        tags: ["Customers"],
        protect: true,
      },
    })
    .input(
      sectionFieldsSchema
        .partial()
        .extend({ sectionPublicId: z.string().min(12) }),
    )
    .output(customerMutationResponseSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const { sectionPublicId, ...fields } = input;
      const section = await getAdminSection(ctx.db, userId, sectionPublicId);

      const result = await customerRepo.updateSection(
        ctx.db,
        section.id,
        fields,
      );
      if (!result) throw failed("update section");

      return result;
    }),
  deleteSection: protectedProcedure
    .meta({
      openapi: {
        summary: "Delete a customer section",
        method: "DELETE",
        path: "/customer-sections/{sectionPublicId}",
        description: "Deletes a customer information section (admins only)",
        tags: ["Customers"],
        protect: true,
      },
    })
    .input(z.object({ sectionPublicId: z.string().min(12) }))
    .output(customerMutationResponseSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const section = await getAdminSection(
        ctx.db,
        userId,
        input.sectionPublicId,
      );

      const result = await customerRepo.softDeleteSection(ctx.db, section.id);
      if (!result) throw failed("delete section");

      return result;
    }),
  deleteAttachment: protectedProcedure
    .meta({
      openapi: {
        summary: "Delete a customer attachment",
        method: "DELETE",
        path: "/customer-attachments/{attachmentPublicId}",
        description: "Deletes a file of a customer (admins only)",
        tags: ["Customers"],
        protect: true,
      },
    })
    .input(z.object({ attachmentPublicId: z.string().min(12) }))
    .output(customerMutationResponseSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const attachment = await customerRepo.getAttachmentByPublicId(
        ctx.db,
        input.attachmentPublicId,
      );

      if (!attachment || attachment.customer.deletedAt)
        throw new TRPCError({
          message: `Attachment with public ID ${input.attachmentPublicId} not found`,
          code: "NOT_FOUND",
        });

      await assertAdmin(ctx.db, userId, attachment.customer.workspaceId);

      const result = await customerRepo.softDeleteAttachment(
        ctx.db,
        attachment.id,
      );
      if (!result) throw failed("delete attachment");

      const bucket = process.env.NEXT_PUBLIC_ATTACHMENTS_BUCKET_NAME;
      if (bucket) {
        try {
          await deleteObject(bucket, attachment.s3Key);
        } catch (error) {
          log.error(
            { err: error, s3Key: attachment.s3Key },
            "Failed to delete customer attachment from storage",
          );
        }
      }

      return result;
    }),
});
