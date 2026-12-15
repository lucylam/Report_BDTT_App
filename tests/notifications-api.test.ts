import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/notifications/route";
import { BDTT_REMINDER_EVENT_TYPE_LIST, BDTT_REMINDER_EVENT_TYPES } from "@/lib/api/bdttReminderNotifications";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  server: vi.fn(),
  trialRun: vi.fn(),
  notificationsData: vi.fn()
}));

vi.mock("@/lib/api/session", async (original) => ({
  ...await original<typeof import("@/lib/api/session")>(),
  getAuthenticatedAccount: mocks.auth
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: mocks.server
}));
vi.mock("@/lib/api/demoMode", () => ({
  getActiveBdttTrialRun: mocks.trialRun
}));

const createSupabaseMock = () => {
  const notCalls: unknown[][] = [];
  const notifChain = {
    select: vi.fn(() => notifChain),
    eq: vi.fn(() => notifChain),
    not: vi.fn((...args: unknown[]) => {
      notCalls.push(args);
      return notifChain;
    }),
    or: vi.fn(() => notifChain),
    order: vi.fn(() => notifChain),
    limit: vi.fn(() => mocks.notificationsData())
  };
  const campaignChain = {
    select: vi.fn(() => campaignChain),
    eq: vi.fn(() => campaignChain),
    limit: vi.fn(() => campaignChain),
    maybeSingle: vi.fn(async () => ({ data: { id: "campaign-1" }, error: null }))
  };
  return {
    notCalls,
    from: vi.fn((table: string) => (table === "bdtt_campaigns" ? campaignChain : notifChain))
  };
};

describe("GET /api/notifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({
      ok: true,
      profile: { id: "profile-1", username: "001496" },
      account: { username: "001496" }
    });
    mocks.trialRun.mockResolvedValue(null);
  });

  it("excludes BDTT late-report reminder notifications at both query and response level", async () => {
    const supabase = createSupabaseMock();
    mocks.server.mockResolvedValue(supabase);
    mocks.notificationsData.mockResolvedValue({
      data: [
        {
          id: "1",
          module: "bdtt",
          event_type: "bdtt_admin_missing_report_summary",
          entity_id: null,
          href: null,
          title: "14:00 · Toàn tổ: 29/29 người chưa báo cáo",
          message: "Mở danh sách Nhân sự để kiểm tra từng người.",
          read_at: null,
          created_at: "2026-12-14T07:14:10.000Z"
        },
        {
          id: "2",
          module: "leave",
          event_type: "leave_plan_approved",
          entity_id: "plan-1",
          href: "/xuong/nghi-phep",
          title: "Kế hoạch nghỉ phép tháng 12 đã duyệt",
          message: "Quản đốc đã duyệt bảng tháng của đơn vị.",
          read_at: null,
          created_at: "2026-12-15T01:00:00.000Z"
        }
      ],
      error: null
    });

    const response = await GET(new Request("http://localhost:3000/api/notifications"));
    const body = (await response.json()) as { ok: boolean; notifications: Array<{ id: string; eventType: string }> };

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.notifications.map((n) => n.id)).toEqual(["2"]);
    expect(BDTT_REMINDER_EVENT_TYPES.size).toBe(3);
    expect(supabase.notCalls).toEqual([
      ["event_type", "in", `(${BDTT_REMINDER_EVENT_TYPE_LIST.join(",")})`]
    ]);
  });
});
