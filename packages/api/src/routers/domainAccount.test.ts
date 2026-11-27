import { beforeEach, describe, expect, it, vi } from "vitest";

import * as domainAccountRepo from "@kan/db/repository/domainAccount.repo";
import * as permissionRepo from "@kan/db/repository/permission.repo";
import * as workspaceRepo from "@kan/db/repository/workspace.repo";

import { domainAccountRouter } from "./domainAccount";

vi.mock("@kan/db/repository/domainAccount.repo", () => ({
  createMany: vi.fn(),
  getAllByWorkspaceId: vi.fn(),
  getByPublicId: vi.fn(),
  softDelete: vi.fn(),
  update: vi.fn(),
}));
vi.mock("@kan/db/repository/workspace.repo", () => ({
  getByPublicId: vi.fn(),
}));
vi.mock("@kan/db/repository/permission.repo", () => ({
  getMemberWithRole: vi.fn(),
}));

const workspacePublicId = "workspace-123";
const domainAccountPublicId = "domain-12345";

const caller = domainAccountRouter.createCaller({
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

const fields = (name: string, url: string | null = null) => ({
  name,
  url,
  domainExpiresAt: null,
  domainProvider: null,
  hostingProvider: null,
  mailProvider: null,
  renewalDate: null,
  price: null,
  cost: null,
  paymentStatus: null,
  notes: null,
});

const listItem = (name: string, url: string | null) => ({
  ...fields(name, url),
  publicId: `${name}`.padEnd(12, "0"),
  createdAt: new Date(),
  updatedAt: null,
});

describe("domainAccount router", () => {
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
  });

  it("rejects users who are not members of the workspace", async () => {
    vi.mocked(permissionRepo.getMemberWithRole).mockResolvedValue(undefined);

    await expect(caller.list({ workspacePublicId })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("rejects non-admin members", async () => {
    mockMember("member");

    await expect(caller.list({ workspacePublicId })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      caller.create({ workspacePublicId, ...fields("evenpo.com") }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(domainAccountRepo.getAllByWorkspaceId).not.toHaveBeenCalled();
    expect(domainAccountRepo.createMany).not.toHaveBeenCalled();
  });

  it("lists domain accounts for admins", async () => {
    mockMember("admin");
    vi.mocked(domainAccountRepo.getAllByWorkspaceId).mockResolvedValue([
      listItem("evenpo", "https://www.evenpo.com/"),
    ]);

    const result = await caller.list({ workspacePublicId });

    expect(result).toHaveLength(1);
    expect(domainAccountRepo.getAllByWorkspaceId).toHaveBeenCalledWith({}, 1);
  });

  it("skips duplicate rows on import", async () => {
    mockMember("admin");
    vi.mocked(domainAccountRepo.getAllByWorkspaceId).mockResolvedValue([
      listItem("Fovika", "http://fovika.com"),
    ]);
    vi.mocked(domainAccountRepo.createMany).mockImplementation((_db, args) =>
      Promise.resolve(
        args.items.map((_, i) => ({ publicId: `created-${i}`.padEnd(12) })),
      ),
    );

    const result = await caller.import({
      workspacePublicId,
      items: [
        fields("fovika", "http://FOVIKA.com"),
        fields("Helka", "https://www.helka.com.tr/tr"),
        fields("Helka", "https://www.helka.com.tr/tr"),
        fields("Helka Beton"),
      ],
    });

    expect(result).toEqual({ created: 2, skipped: 2 });
    expect(
      vi
        .mocked(domainAccountRepo.createMany)
        .mock.calls[0]?.[1].items.map((item) => item.name),
    ).toEqual(["Helka", "Helka Beton"]);
  });

  it("normalises empty strings to null", async () => {
    mockMember("admin");
    vi.mocked(domainAccountRepo.createMany).mockResolvedValue([
      { publicId: domainAccountPublicId },
    ]);

    await caller.create({
      workspacePublicId,
      ...fields("Roya Evleri"),
      url: "  ",
      notes: "",
    });

    expect(
      vi.mocked(domainAccountRepo.createMany).mock.calls[0]?.[1].items[0],
    ).toMatchObject({ name: "Roya Evleri", url: null, notes: null });
  });

  it("checks admin rights in the domain account's workspace on update", async () => {
    vi.mocked(domainAccountRepo.getByPublicId).mockResolvedValue({
      id: 5,
      workspaceId: 2,
    });
    mockMember("member");

    await expect(
      caller.update({ domainAccountPublicId, price: 6000 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(permissionRepo.getMemberWithRole).toHaveBeenCalledWith(
      {},
      "user-123",
      2,
    );
    expect(domainAccountRepo.update).not.toHaveBeenCalled();
  });

  it("soft deletes as admin", async () => {
    vi.mocked(domainAccountRepo.getByPublicId).mockResolvedValue({
      id: 5,
      workspaceId: 1,
    });
    mockMember("admin");
    vi.mocked(domainAccountRepo.softDelete).mockResolvedValue({
      publicId: domainAccountPublicId,
    });

    await caller.delete({ domainAccountPublicId });

    expect(domainAccountRepo.softDelete).toHaveBeenCalledWith(
      {},
      { domainAccountId: 5, deletedBy: "user-123" },
    );
  });
});
