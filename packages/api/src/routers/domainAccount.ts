import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { dbClient } from "@kan/db/client";
import * as domainAccountRepo from "@kan/db/repository/domainAccount.repo";
import * as permissionRepo from "@kan/db/repository/permission.repo";
import * as workspaceRepo from "@kan/db/repository/workspace.repo";

import {
  domainAccountImportResponseSchema,
  domainAccountListItemSchema,
  domainAccountMutationResponseSchema,
  domainPaymentStatusSchema,
} from "../schemas";
import { createTRPCRouter, protectedProcedure } from "../trpc";

const MAX_IMPORT_ROWS = 1000;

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

const amountSchema = z.number().int().min(0).max(1_000_000_000).nullable();

const domainAccountFieldsSchema = z.object({
  name: z.string().trim().min(1).max(255),
  url: optionalText(2048),
  domainExpiresAt: dateSchema.nullable(),
  domainProvider: optionalText(100),
  hostingProvider: optionalText(100),
  mailProvider: optionalText(100),
  renewalDate: dateSchema.nullable(),
  price: amountSchema,
  cost: amountSchema,
  paymentStatus: domainPaymentStatusSchema.nullable(),
  notes: optionalText(5000),
});

const requireUserId = (userId: string | undefined) => {
  if (!userId)
    throw new TRPCError({
      message: `User not authenticated`,
      code: "UNAUTHORIZED",
    });
  return userId;
};

/** Domain accounts are visible to workspace admins only. */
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
      message: `Only workspace admins can manage domain accounts`,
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

const getAdminDomainAccount = async (
  db: dbClient,
  userId: string,
  domainAccountPublicId: string,
) => {
  const domainAccount = await domainAccountRepo.getByPublicId(
    db,
    domainAccountPublicId,
  );

  if (!domainAccount)
    throw new TRPCError({
      message: `Domain account with public ID ${domainAccountPublicId} not found`,
      code: "NOT_FOUND",
    });

  await assertAdmin(db, userId, domainAccount.workspaceId);
  return domainAccount;
};

const duplicateKey = (item: { name: string; url: string | null }) =>
  `${item.name.trim().toLocaleLowerCase("tr")}|${(item.url ?? "").trim().toLowerCase()}`;

export const domainAccountRouter = createTRPCRouter({
  list: protectedProcedure
    .meta({
      openapi: {
        summary: "List domain accounts",
        method: "GET",
        path: "/workspaces/{workspacePublicId}/domain-accounts",
        description:
          "Lists the client domain / hosting accounts of a workspace (admins only)",
        tags: ["Domain accounts"],
        protect: true,
      },
    })
    .input(z.object({ workspacePublicId: z.string().min(12) }))
    .output(z.array(domainAccountListItemSchema))
    .query(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const workspace = await getAdminWorkspace(
        ctx.db,
        userId,
        input.workspacePublicId,
      );

      return domainAccountRepo.getAllByWorkspaceId(ctx.db, workspace.id);
    }),
  create: protectedProcedure
    .meta({
      openapi: {
        summary: "Create a domain account",
        method: "POST",
        path: "/domain-accounts",
        description: "Adds a domain account to a workspace (admins only)",
        tags: ["Domain accounts"],
        protect: true,
      },
    })
    .input(
      domainAccountFieldsSchema.extend({
        workspacePublicId: z.string().min(12),
      }),
    )
    .output(domainAccountMutationResponseSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const { workspacePublicId, ...fields } = input;
      const workspace = await getAdminWorkspace(
        ctx.db,
        userId,
        workspacePublicId,
      );

      const [result] = await domainAccountRepo.createMany(ctx.db, {
        workspaceId: workspace.id,
        createdBy: userId,
        items: [fields],
      });

      if (!result)
        throw new TRPCError({
          message: `Failed to create domain account`,
          code: "INTERNAL_SERVER_ERROR",
        });

      return result;
    }),
  import: protectedProcedure
    .meta({
      openapi: {
        summary: "Import domain accounts",
        method: "POST",
        path: "/workspaces/{workspacePublicId}/domain-accounts/import",
        description:
          "Bulk-adds domain accounts (admins only). Rows whose name and URL match an existing account are skipped.",
        tags: ["Domain accounts"],
        protect: true,
      },
    })
    .input(
      z.object({
        workspacePublicId: z.string().min(12),
        items: z.array(domainAccountFieldsSchema).min(1).max(MAX_IMPORT_ROWS),
      }),
    )
    .output(domainAccountImportResponseSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const workspace = await getAdminWorkspace(
        ctx.db,
        userId,
        input.workspacePublicId,
      );

      const existing = await domainAccountRepo.getAllByWorkspaceId(
        ctx.db,
        workspace.id,
      );
      const seen = new Set(existing.map(duplicateKey));
      const items = input.items.filter((item) => {
        const key = duplicateKey(item);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      const created = await domainAccountRepo.createMany(ctx.db, {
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
        summary: "Update a domain account",
        method: "PUT",
        path: "/domain-accounts/{domainAccountPublicId}",
        description: "Updates a domain account (admins only)",
        tags: ["Domain accounts"],
        protect: true,
      },
    })
    .input(
      domainAccountFieldsSchema.partial().extend({
        domainAccountPublicId: z.string().min(12),
      }),
    )
    .output(domainAccountMutationResponseSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const { domainAccountPublicId, ...fields } = input;
      const domainAccount = await getAdminDomainAccount(
        ctx.db,
        userId,
        domainAccountPublicId,
      );

      const result = await domainAccountRepo.update(
        ctx.db,
        domainAccount.id,
        fields,
      );

      if (!result)
        throw new TRPCError({
          message: `Failed to update domain account`,
          code: "INTERNAL_SERVER_ERROR",
        });

      return result;
    }),
  delete: protectedProcedure
    .meta({
      openapi: {
        summary: "Delete a domain account",
        method: "DELETE",
        path: "/domain-accounts/{domainAccountPublicId}",
        description: "Deletes a domain account (admins only)",
        tags: ["Domain accounts"],
        protect: true,
      },
    })
    .input(z.object({ domainAccountPublicId: z.string().min(12) }))
    .output(domainAccountMutationResponseSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = requireUserId(ctx.user?.id);
      const domainAccount = await getAdminDomainAccount(
        ctx.db,
        userId,
        input.domainAccountPublicId,
      );

      const result = await domainAccountRepo.softDelete(ctx.db, {
        domainAccountId: domainAccount.id,
        deletedBy: userId,
      });

      if (!result)
        throw new TRPCError({
          message: `Failed to delete domain account`,
          code: "INTERNAL_SERVER_ERROR",
        });

      return result;
    }),
});
