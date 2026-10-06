import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/tasks/delete/route";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  server: vi.fn(),
  from: vi.fn(),
  taskLookup: vi.fn(),
  campaignLookup: vi.fn(),
  progressLookup: vi.fn(),
  taskDelete: vi.fn(),
  storageRemove: vi.fn()
}));

vi.mock("@/lib/api/session", async (original) => ({
  ...await original<typeof import("@/lib/api/session")>(),
  getAuthenticatedDataAdmin: mocks.auth
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: mocks.server
}));

const TASK_ID = "00000000-0000-4000-8000-000000000011";

const request = (
  body: unknown,
  origin = "http://localhost:3001"
): Request => new Request("http://localhost:3001/api/tasks/delete", {
  method: "POST",
  headers: {
    origin,
    host: "localhost:3001",
    "content-type": "application/json"
  },
  body: JSON.stringify(body)
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({
    ok: true,
    profile: { id: "admin", username: "vinhlpp" },
    account: { username: "vinhlpp" }
  });
  mocks.taskLookup.mockResolvedValue({
    data: { id: TASK_ID, wo: "WO-DELETE", tagname: "TAG-DELETE", campaign_id: "campaign-2026" },
    error: null
  });
  mocks.campaignLookup.mockResolvedValue({
    data: {
      id: "campaign-2026",
      code: "BDTT-2026",
      name: "BDTT 2026",
      campaign_year: 2026,
      status: "active",
      version: 1,
      start_date: "2026-09-01",
      finish_date: "2026-10-31",
      archived_at: null
    },
    error: null
  });
  mocks.progressLookup.mockResolvedValue({ data: [], error: null });
  mocks.taskDelete.mockResolvedValue({ data: { id: TASK_ID }, error: null });
  mocks.storageRemove.mockResolvedValue({ error: null });

  mocks.from.mockImplementation((table: string) => {
    if (table === "progress") {
      return {
        select: () => ({ eq: () => ({ eq: mocks.progressLookup }) })
      };
    }
    if (table === "tasks") {
      return {
        select: () => ({ eq: () => ({ maybeSingle: mocks.taskLookup }) }),
        delete: () => ({
          eq: () => ({
            eq: () => ({
              select: () => ({ maybeSingle: mocks.taskDelete })
            })
          })
        })
      };
    }
    if (table === "bdtt_campaigns") {
      return {
        select: () => ({
          limit: () => ({
            eq: () => ({ maybeSingle: mocks.campaignLookup })
          })
        })
      };
    }
    throw new Error(`Unexpected table ${table}`);
  });
  mocks.server.mockResolvedValue({
    from: mocks.from,
    storage: {
      from: () => ({ remove: mocks.storageRemove })
    }
  });
});

describe("permanent task deletion API", () => {
  it("rejects cross-origin requests before loading Supabase", async () => {
    const response = await POST(request({ taskId: TASK_ID }, "https://outside.invalid"));
    expect(response.status).toBe(403);
    expect(mocks.server).not.toHaveBeenCalled();
  });

  it("rejects users other than the DATA admin", async () => {
    mocks.auth.mockResolvedValue({ ok: false, status: 403, error: "Không có quyền" });
    const response = await POST(request({ taskId: TASK_ID, confirmation: "WO-DELETE" }));
    expect(response.status).toBe(403);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("requires the exact WO before deleting", async () => {
    const response = await POST(request({ taskId: TASK_ID, confirmation: "SAI-WO" }));
    expect(response.status).toBe(400);
    expect(mocks.taskDelete).not.toHaveBeenCalled();
  });

  it("deletes the task and removes stored progress photos", async () => {
    mocks.progressLookup.mockResolvedValue({
      data: [
        {
          photo_path: "person/task/date-a.jpg",
          photo_paths: [
            "person/task/date-a.jpg",
            "person/task/date-b.jpg",
            "https://example.invalid/legacy.jpg"
          ]
        }
      ],
      error: null
    });

    const response = await POST(request({
      taskId: TASK_ID,
      confirmation: "WO-DELETE"
    }));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({ ok: true, taskId: TASK_ID, removedPhotos: 2 });
    expect(mocks.taskDelete).toHaveBeenCalledOnce();
    expect(mocks.storageRemove).toHaveBeenCalledWith([
      "person/task/date-a.jpg",
      "person/task/date-b.jpg"
    ]);
  });
});
