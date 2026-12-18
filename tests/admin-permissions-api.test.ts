import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as resetPasswordPost } from "@/app/api/auth/admin-reset-password/route";
import { DELETE as revokeRoleDelete, POST as grantRolePost } from "@/app/api/xuong/quan-tri/vai-tro/route";
import { POST as accountStatusPost } from "@/app/api/xuong/quan-tri/tai-khoan/route";
import { getXuongToday } from "@/lib/xuong/permissions";
import type { XuongActor } from "@/lib/xuong/types";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  server: vi.fn(),
  xuongContext: vi.fn(),
  writeAudit: vi.fn()
}));

vi.mock("@/lib/api/session", async (original) => ({
  ...await original<typeof import("@/lib/api/session")>(),
  getAuthenticatedAccount: mocks.auth
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: mocks.server
}));
vi.mock("@/lib/xuong/actor", () => ({
  getXuongContext: mocks.xuongContext
}));
vi.mock("@/lib/xuong/audit", () => ({
  writeXuongAudit: mocks.writeAudit
}));

const req = (url: string, method: string, body: unknown): Request =>
  new Request(url, {
    method,
    headers: {
      origin: "http://localhost:3000",
      host: "localhost:3000",
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });

const makeActor = (roles: XuongActor["roles"]): XuongActor => ({
  employeeId: "001496",
  profileId: "profile-admin",
  fullName: "Lâm Phùng Phước Vinh",
  title: "Kỹ sư",
  workMode: "office",
  unitId: "nvx",
  unitName: "Nhân viên Xưởng",
  roles
});

const TODAY = getXuongToday();

describe("Production admin RBAC guards", () => {
  it("Quản đốc không được gán hoặc thu hồi ủy quyền, kể cả gọi API trực tiếp", async () => {
    const from = vi.fn();
    mocks.xuongContext.mockResolvedValue({ ok: true, supabase: { from }, actor: makeActor([{ role: "manager", scopeUnitId: null, validFrom: "2026-01-01", validTo: null }]) });
    const url = "http://localhost:3000/api/xuong/quan-tri/vai-tro";
    expect((await grantRolePost(req(url, "POST", { employeeId: "000111", role: "unit_head", scopeUnitId: "tbch", validFrom: TODAY, validTo: TODAY }))).status).toBe(403);
    expect((await revokeRoleDelete(req(url, "DELETE", { id: "delegation", reason: "test" }))).status).toBe(403);
    expect(from).not.toHaveBeenCalled();
  });
  it("Đội trưởng không được ủy quyền khác đội hoặc gán quyền dài hạn", async () => {
    const actor = { ...makeActor([{ role: "unit_head", scopeUnitId: "tbch", validFrom: "2026-01-01", validTo: null }]), unitId: "tbch" };
    const from = vi.fn();
    mocks.xuongContext.mockResolvedValue({ ok: true, supabase: { from }, actor });
    const url = "http://localhost:3000/api/xuong/quan-tri/vai-tro";
    expect((await grantRolePost(req(url, "POST", { employeeId: "000111", role: "unit_head", scopeUnitId: "tbdl", validFrom: TODAY, validTo: TODAY }))).status).toBe(403);
    expect((await grantRolePost(req(url, "POST", { employeeId: "000111", role: "unit_head", scopeUnitId: "tbch", validFrom: TODAY }))).status).toBe(403);
    expect(from).not.toHaveBeenCalled();
  });

  it("Đội trưởng chính thức ủy quyền có thời hạn cho nhân sự cùng đội", async () => {
    const actor = { ...makeActor([{ role: "unit_head", scopeUnitId: "tbch", validFrom: "2026-01-01", validTo: null }]), unitId: "tbch" };
    const insert = vi.fn(() => ({ select: () => ({ single: async () => ({ data: { id: "delegation-1" }, error: null }) }) }));
    const supabase = { from: vi.fn((table: string) => table === "core_employee_assignments" ? {
      select: () => ({ eq: () => ({ eq: async () => ({ data: [{ valid_from: "2026-01-01", valid_to: null }], error: null }) }) })
    } : table === "core_employees" ? {
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: "000111" }, error: null }) }) }) })
    } : { insert }) };
    mocks.xuongContext.mockResolvedValue({ ok: true, supabase, actor });
    const body = { employeeId: "000111", role: "unit_head", scopeUnitId: "tbch", validFrom: TODAY, validTo: TODAY };
    const url = "http://localhost:3000/api/xuong/quan-tri/vai-tro";
    expect((await grantRolePost(req(url, "POST", body))).status).toBe(200);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ delegated_by: actor.employeeId, scope_unit_id: "tbch", valid_to: TODAY }));
    mocks.xuongContext.mockResolvedValue({ ok: true, supabase, actor: { ...actor, roles: [{ ...actor.roles[0], validTo: TODAY }] } });
    expect((await grantRolePost(req(url, "POST", body))).status).toBe(403);
  });
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.writeAudit.mockResolvedValue({ error: null });
  });

  it("blocks BDTT group leader (role=admin without Xuong admin or vinhlpp) from resetting password", async () => {
    mocks.auth.mockResolvedValue({
      ok: true,
      profile: { id: "profile-leader" },
      account: { username: "linhln", role: "admin" }
    });
    const supabase = {
      from: vi.fn((table: string) => {
        if (table === "core_employees") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: "000126", active: true }, error: null })
              })
            })
          };
        }
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({
                data: [{ role: "unit_head", valid_from: "2026-01-01", valid_to: null }],
                error: null
              })
            })
          })
        };
      })
    };
    mocks.server.mockResolvedValue(supabase);

    const response = await resetPasswordPost(
      req("http://localhost:3000/api/auth/admin-reset-password", "POST", { username: "haivn" })
    );
    expect(response.status).toBe(403);
  });

  it("blocks manager (Quản đốc) without admin role from resetting password", async () => {
    mocks.auth.mockResolvedValue({
      ok: true,
      profile: { id: "profile-qd" },
      account: { username: "kiaq", role: "admin" }
    });
    const supabase = {
      from: vi.fn((table: string) => {
        if (table === "core_employees") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: "000101", active: true }, error: null })
              })
            })
          };
        }
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({ data: [], error: null })
            })
          })
        };
      })
    };
    mocks.server.mockResolvedValue(supabase);

    const response = await resetPasswordPost(
      req("http://localhost:3000/api/auth/admin-reset-password", "POST", { username: "haivn" })
    );
    expect(response.status).toBe(403);
  });

  it("allows Xuong admin to reset password and writes audit log", async () => {
    mocks.auth.mockResolvedValue({
      ok: true,
      profile: { id: "profile-admin2" },
      account: { username: "sysadmin2", role: "worker" }
    });
    const updateAuth = vi.fn(async () => ({ error: null }));
    const updateProfileEq = vi.fn(async () => ({ error: null }));
    const supabase = {
      auth: { admin: { updateUserById: updateAuth } },
      from: vi.fn((table: string) => {
        if (table === "core_employees") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: "009999", active: true }, error: null })
              })
            })
          };
        }
        if (table === "core_role_assignments") {
          return {
            select: () => ({
              eq: () => ({
                eq: async () => ({
                  data: [{ role: "admin", valid_from: "2026-01-01", valid_to: null }],
                  error: null
                })
              })
            })
          };
        }
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: "target-id", username: "haivn", is_active: true },
                error: null
              })
            })
          }),
          update: () => ({ eq: updateProfileEq })
        };
      })
    };
    mocks.server.mockResolvedValue(supabase);

    const response = await resetPasswordPost(
      req("http://localhost:3000/api/auth/admin-reset-password", "POST", {
        username: "haivn",
        reason: "Nhân viên quên mật khẩu"
      })
    );
    expect(response.status).toBe(200);
    expect(updateAuth).toHaveBeenCalledTimes(1);
    expect(updateProfileEq).toHaveBeenCalledWith("id", "target-id");
    expect(mocks.writeAudit).toHaveBeenCalledWith(
      supabase,
      expect.objectContaining({
        actorId: "009999",
        entity: "auth_account",
        entityId: "target-id",
        action: "reset_password",
        reason: "Nhân viên quên mật khẩu"
      })
    );
  });

  it("blocks revoking the last remaining active admin role", async () => {
    const adminActor = makeActor([
      { role: "admin", scopeUnitId: null, validFrom: "2026-01-01", validTo: null }
    ]);
    const supabase = {
      from: vi.fn(() => ({
        select: (cols: string) => {
          if (cols.includes("employee_id")) {
            return {
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: "role-last-admin",
                    employee_id: "001496",
                    role: "admin",
                    scope_unit_id: null,
                    valid_from: "2026-01-01",
                    valid_to: null
                  },
                  error: null
                })
              })
            };
          }
          return {
            eq: async () => ({
              data: [{ id: "role-last-admin", valid_from: "2026-01-01", valid_to: null }],
              error: null
            })
          };
        }
      }))
    };
    mocks.xuongContext.mockResolvedValue({ ok: true, supabase, actor: adminActor });

    const response = await revokeRoleDelete(
      req("http://localhost:3000/api/xuong/quan-tri/vai-tro", "DELETE", {
        id: "role-last-admin",
        reason: "Thử gỡ admin cuối"
      })
    );
    expect(response.status).toBe(409);
  });

  it("blocks admin from self-locking and blocks manager from locking accounts", async () => {
    const adminActor = makeActor([
      { role: "admin", scopeUnitId: null, validFrom: TODAY, validTo: null }
    ]);
    const supabase = {
      from: vi.fn(() => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { id: "001496", full_name: "Vinh", auth_user_id: "profile-admin" },
              error: null
            })
          })
        })
      }))
    };
    mocks.xuongContext.mockResolvedValue({ ok: true, supabase, actor: adminActor });

    const selfLockRes = await accountStatusPost(
      req("http://localhost:3000/api/xuong/quan-tri/tai-khoan", "POST", {
        employeeId: "001496",
        active: false,
        reason: "Test self lock"
      })
    );
    expect(selfLockRes.status).toBe(400);

    const managerActor = makeActor([
      { role: "manager", scopeUnitId: null, validFrom: TODAY, validTo: null }
    ]);
    mocks.xuongContext.mockResolvedValue({ ok: true, supabase, actor: managerActor });

    const managerLockRes = await accountStatusPost(
      req("http://localhost:3000/api/xuong/quan-tri/tai-khoan", "POST", {
        employeeId: "000329",
        active: false,
        reason: "Không có quyền"
      })
    );
    expect(managerLockRes.status).toBe(403);
  });
});
