import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/exports/tasks/route";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  server: vi.fn(),
  campaign: vi.fn(),
  snapshot: vi.fn(),
  scope: vi.fn(),
  workbook: vi.fn()
}));

vi.mock("@/lib/api/session", () => ({ getAuthenticatedAccount: mocks.auth }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: mocks.server }));
vi.mock("@/lib/api/campaigns", () => ({
  getRequestedCampaignId: (request: Request) => new URL(request.url).searchParams.get("campaignId"),
  loadCampaignData: mocks.campaign
}));
vi.mock("@/lib/api/bdttSnapshot", () => ({ loadBdttSnapshot: mocks.snapshot }));
vi.mock("@/lib/api/campaignScope", () => ({ getCampaignScopedAppData: mocks.scope }));
vi.mock("@/lib/excel/styledWorkbook", () => ({
  buildStyledExportWorkbookBytes: mocks.workbook,
  EXCEL_EXPORT_MIME_TYPE: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
}));

const campaign = {
  id: "campaign-2026",
  code: "BDTT-2026",
  name: "BDTT 2026",
  year: 2026,
  status: "active",
  version: 1,
  startDate: "2026-09-01",
  finishDate: "2026-10-31"
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.server.mockResolvedValue({});
  mocks.auth.mockResolvedValue({
    ok: true,
    account: { id: "guest", username: "guest", role: "viewer" },
    profile: { id: "guest-profile" }
  });
  mocks.campaign.mockResolvedValue({
    campaigns: [campaign],
    activeCampaign: campaign,
    selectedCampaign: campaign,
    groups: [],
    subgroups: [],
    members: []
  });
  mocks.snapshot.mockResolvedValue({ tasks: [], progress: [] });
  mocks.scope.mockImplementation(({ data }) => data);
  mocks.workbook.mockReturnValue(Buffer.from([80, 75]));
});

describe("task Excel export API", () => {
  it("allows guest to export the scoped active campaign", async () => {
    const response = await GET(new Request(
      "http://localhost:3001/api/exports/tasks?campaignId=campaign-2026"
    ));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toContain("BDTT-2026-guest-");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([80, 75]));
    expect(mocks.campaign).toHaveBeenCalledWith(expect.objectContaining({
      account: expect.objectContaining({ username: "guest" }),
      profileId: "guest-profile",
      requestedCampaignId: "campaign-2026"
    }));
    expect(mocks.snapshot).toHaveBeenCalledWith(expect.anything(), "campaign-2026");
    expect(mocks.scope).toHaveBeenCalledOnce();
  });

  it("still rejects unauthenticated requests", async () => {
    mocks.auth.mockResolvedValue({ ok: false, status: 401, error: "Chưa đăng nhập" });

    const response = await GET(new Request("http://localhost:3001/api/exports/tasks"));

    expect(response.status).toBe(401);
    expect(mocks.campaign).not.toHaveBeenCalled();
    expect(mocks.workbook).not.toHaveBeenCalled();
  });
});
