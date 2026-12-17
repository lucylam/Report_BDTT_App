import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ALL_TEST_PERSONAS,
  formatTestPersonaOption,
  getTestPersona,
  SEED_PERSONNEL_ROWS,
  TEST_PERSONA_GROUPS,
  TEST_PERSONAS
} from "@/lib/xuong/testPersonas";
import { handleTestApiRequest, TEST_ACCOUNT_KEY, TEST_MODE_KEY, TEST_ROLE_KEY } from "@/lib/xuong/testStore";

const createMemoryStorage = (): Storage => {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => Array.from(store.keys())[index] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, value);
    }
  };
};

describe("Danh sách 55 CBCNV và giả lập Chế độ Test", () => {
  const storage = createMemoryStorage();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal("window", {
      localStorage: storage,
      location: { origin: "https://bdtt.example.com" }
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("ALL_TEST_PERSONAS có đủ 55 CBCNV không trùng khớp với SEED_PERSONNEL_ROWS", () => {
    expect(ALL_TEST_PERSONAS).toHaveLength(55);
    const empIds = new Set(ALL_TEST_PERSONAS.map((p) => p.actor.employeeId));
    expect(empIds.size).toBe(55);
    for (const emp of SEED_PERSONNEL_ROWS.employees) {
      expect(empIds.has(emp.id)).toBe(true);
    }
  });

  it("TEST_PERSONA_GROUPS phân nhóm đủ 55 người theo 5 đơn vị và chuẩn hóa tên Xưởng Điều khiển", () => {
    expect(TEST_PERSONA_GROUPS).toHaveLength(5);
    const total = TEST_PERSONA_GROUPS.reduce((sum, g) => sum + g.personas.length, 0);
    expect(total).toBe(55);
    const nvxGroup = TEST_PERSONA_GROUPS.find((g) => g.unitId === "nvx");
    expect(nvxGroup?.unitLabel).toBe("Xưởng Điều khiển");
    expect(nvxGroup?.personas).toHaveLength(5);
  });

  it("getTestPersona hỗ trợ cả preset ID cũ và MSNV của bất kỳ CBCNV nào", () => {
    expect(getTestPersona("qd").actor.employeeId).toBe("000101");
    expect(getTestPersona("tong_hop").actor.employeeId).toBe("001496");
    expect(getTestPersona("dt_tbdl").actor.employeeId).toBe("000332");
    expect(TEST_PERSONAS).toHaveLength(8);

    const vu = getTestPersona("000172");
    expect(vu.actor.fullName).toBe("Nguyễn Văn Vũ");
    expect(vu.actor.unitId).toBe("tbch");
    expect(formatTestPersonaOption(vu)).toContain("000172");

    const quyen = getTestPersona("000326");
    expect(quyen.actor.fullName).toBe("Trần Tuyết Quyên");
    expect(quyen.actor.unitId).toBe("nvx");

    const toan = getTestPersona("000327");
    expect(toan.actor.fullName).toBe("Nguyễn Quốc Toản");
    expect(formatTestPersonaOption(toan)).toContain("Kíp 1");
  });

  it("handleTestApiRequest xử lý cục bộ /api/modules, /api/notifications, /api/xuong/me, /api/xuong/nghi-phep/bang và /api/auth/logout", async () => {
    storage.setItem(TEST_ACCOUNT_KEY, "1");
    storage.setItem(TEST_MODE_KEY, "1");
    storage.setItem(TEST_ROLE_KEY, "000172");

    const meRes = await handleTestApiRequest("https://bdtt.example.com/api/xuong/me");
    expect(meRes?.status).toBe(200);
    const meJson = (await meRes!.json()) as { ok: boolean; actor: { employeeId: string; fullName: string } };
    expect(meJson.ok).toBe(true);
    expect(meJson.actor.employeeId).toBe("000172");
    expect(meJson.actor.fullName).toBe("Nguyễn Văn Vũ");

    const modRes = await handleTestApiRequest("https://bdtt.example.com/api/modules");
    expect(modRes?.status).toBe(200);
    const modJson = (await modRes!.json()) as { ok: boolean; modules: { key: string }[] };
    expect(modJson.modules.map((m) => m.key)).toContain("xuong");

    const notifRes = await handleTestApiRequest("https://bdtt.example.com/api/notifications");
    expect(notifRes?.status).toBe(200);
    const notifJson = (await notifRes!.json()) as { ok: boolean; notifications: unknown[] };
    expect(notifJson.ok).toBe(true);

    const leaveRes = await handleTestApiRequest("https://bdtt.example.com/api/xuong/nghi-phep/bang?thang=2026-12");
    expect(leaveRes?.status).toBe(200);
    const leaveJson = (await leaveRes!.json()) as { ok: boolean; unit: { id: string }; rows: unknown[] };
    expect(leaveJson.ok).toBe(true);
    expect(leaveJson.unit.id).toBe("tbch");
    expect(leaveJson.rows).toHaveLength(14);

    const logoutRes = await handleTestApiRequest("https://bdtt.example.com/api/auth/logout", { method: "POST" });
    expect(logoutRes?.status).toBe(200);
    expect(storage.getItem(TEST_ACCOUNT_KEY)).toBeNull();
    expect(storage.getItem(TEST_MODE_KEY)).toBeNull();
  });
});
