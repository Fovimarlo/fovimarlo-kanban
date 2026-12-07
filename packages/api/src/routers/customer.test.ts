import { beforeEach, describe, expect, it, vi } from "vitest";

import * as customerRepo from "@kan/db/repository/customer.repo";
import * as permissionRepo from "@kan/db/repository/permission.repo";
import * as workspaceRepo from "@kan/db/repository/workspace.repo";

import { customerRouter } from "./customer";

vi.mock("@kan/db/repository/customer.repo", () => ({
  create: vi.fn(),
  createSection: vi.fn(),
  getAllByWorkspaceId: vi.fn(),
  getByPublicId: vi.fn(),
  getClickupIdsByWorkspaceId: vi.fn(),
  getDetailByPublicId: vi.fn(),
  getSectionByPublicId: vi.fn(),
  importMany: vi.fn(),
  move: vi.fn(),
  softDelete: vi.fn(),
  softDeleteSection: vi.fn(),
  update: vi.fn(),
  updateSection: vi.fn(),
}));
vi.mock("@kan/db/repository/workspace.repo", () => ({
  getByPublicId: vi.fn(),
}));
vi.mock("@kan/db/repository/permission.repo", () => ({
  getMemberWithRole: vi.fn(),
}));

const workspacePublicId = "workspace-123";
const customerPublicId = "customer-123";
const sectionPublicId = "section-1234";

const caller = customerRouter.createCaller({
  user: { id: "user-123", name: "Test User", email: "test@example.com" },
  db: {},
} as never);

const mockMember = (role: "admin" | "member") =>
  vi.mocked(permissionRepo.getMemberWithRole).mockResolvedValue({
    id: 7,
    publicId: "member-70000",
    role,
    roleId: null,
  });

const importItem = (name: string, clickupId: string | null) => ({
  clickupId,
  createdAt: new Date("2024-01-01T00:00:00.000Z"),
  name,
  code: null,
  status: "active" as const,
  priority: null,
  emails: [],
  startDate: null,
  endDate: null,
  notes: null,
  sections: [{ title: "Fatura Bilgileri", content: "" }],
});

describe("customer router", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(workspaceRepo.getByPublicId).mockResolvedValue({
      id: 1,
      publicId: workspacePublicId,
      name: "Workspace",
      plan: "free",
      slug: "workspace",
      deletedAt: null,
      createdBy: "user-123",
    });
    vi.mocked(customerRepo.getByPublicId).mockResolvedValue({
      id: 5,
      workspaceId: 1,
      status: "passive",
    });
  });

  it("rejects users who are not members of the workspace", async () => {
    vi.mocked(permissionRepo.getMemberWithRole).mockResolvedValue(undefined);

    await expect(caller.list({ workspacePublicId })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("rejects workspace members who are not admins", async () => {
    mockMember("member");

    await expect(caller.list({ workspacePublicId })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(caller.byId({ customerPublicId })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(customerRepo.getAllByWorkspaceId).not.toHaveBeenCalled();
    expect(customerRepo.getDetailByPublicId).not.toHaveBeenCalled();
  });

  it("lists customers with their section count", async () => {
    mockMember("admin");
    vi.mocked(customerRepo.getAllByWorkspaceId).mockResolvedValue([
      {
        publicId: "customer-001",
        name: "Acme",
        code: "101",
        status: "active",
        index: 0,
        priority: null,
        emails: ["info@acme.com"],
        startDate: null,
        endDate: null,
        notes: null,
        createdAt: new Date(),
        updatedAt: null,
        sections: [{ publicId: "section-0001" }, { publicId: "section-0002" }],
      },
    ]);

    const result = await caller.list({ workspacePublicId });

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ name: "Acme", sectionCount: 2 });
    expect(result[0]).not.toHaveProperty("sections");
  });

  it("skips previously imported and duplicate ClickUp tasks on import", async () => {
    mockMember("admin");
    vi.mocked(customerRepo.getClickupIdsByWorkspaceId).mockResolvedValue([
      "cu-1",
    ]);
    vi.mocked(customerRepo.importMany).mockImplementation((_db, args) =>
      Promise.resolve(args.items.map((_, i) => ({ publicId: `new-${i}` }))),
    );

    const result = await caller.import({
      workspacePublicId,
      items: [
        importItem("Already imported", "cu-1"),
        importItem("New", "cu-2"),
        importItem("Duplicate in batch", "cu-2"),
        importItem("Manual", null),
      ],
    });

    expect(result).toEqual({ created: 2, skipped: 2 });
    const items =
      vi.mocked(customerRepo.importMany).mock.calls[0]?.[1].items ?? [];
    expect(items.map((item) => item.name)).toEqual(["New", "Manual"]);
    // Empty section content is stored as null
    expect(items[0]?.sections[0]).toEqual({
      title: "Fatura Bilgileri",
      content: null,
    });
  });

  it("rejects invalid e-mail addresses", async () => {
    mockMember("admin");

    await expect(
      caller.update({ customerPublicId, emails: ["not-an-email"] }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(customerRepo.update).not.toHaveBeenCalled();
  });

  it("moves a customer from its current status", async () => {
    mockMember("admin");
    vi.mocked(customerRepo.move).mockResolvedValue({
      publicId: customerPublicId,
    });

    await caller.move({ customerPublicId, status: "active", index: 2 });

    expect(customerRepo.move).toHaveBeenCalledWith(
      {},
      {
        customerId: 5,
        workspaceId: 1,
        fromStatus: "passive",
        toStatus: "active",
        index: 2,
      },
    );
  });

  it("returns NOT_FOUND for a missing customer", async () => {
    mockMember("admin");
    vi.mocked(customerRepo.getByPublicId).mockResolvedValue(undefined);

    await expect(caller.delete({ customerPublicId })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("does not allow editing sections of deleted customers", async () => {
    mockMember("admin");
    vi.mocked(customerRepo.getSectionByPublicId).mockResolvedValue({
      id: 9,
      customer: { id: 5, workspaceId: 1, deletedAt: new Date() },
    });

    await expect(
      caller.updateSection({ sectionPublicId, content: "x" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(customerRepo.updateSection).not.toHaveBeenCalled();
  });

  it("checks admin rights on the section's workspace", async () => {
    mockMember("member");
    vi.mocked(customerRepo.getSectionByPublicId).mockResolvedValue({
      id: 9,
      customer: { id: 5, workspaceId: 1, deletedAt: null },
    });

    await expect(
      caller.deleteSection({ sectionPublicId }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(customerRepo.softDeleteSection).not.toHaveBeenCalled();
  });
});
