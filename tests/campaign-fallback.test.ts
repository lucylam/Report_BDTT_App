import { describe, expect, it, vi } from "vitest";
import { loadWithCampaignFallback } from "@/lib/campaignFallback";

type Result = { readonly data: string | null; readonly unauthorized: boolean };

describe("loadWithCampaignFallback", () => {
  it("dùng luôn kết quả khi đợt lưu trên máy hợp lệ", async () => {
    const load = vi.fn(async (): Promise<Result> => ({ data: "ok", unauthorized: false }));
    await expect(loadWithCampaignFallback("real-id", load)).resolves.toEqual({ data: "ok", unauthorized: false });
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith("real-id");
  });

  it("đợt demo bị 403 thì tải lại với đợt mặc định", async () => {
    const load = vi.fn(async (campaignId?: string | null): Promise<Result> =>
      campaignId ? { data: null, unauthorized: false } : { data: "default", unauthorized: false }
    );
    await expect(loadWithCampaignFallback("campaign-bdtt-2026", load)).resolves.toEqual({
      data: "default",
      unauthorized: false
    });
    expect(load.mock.calls).toEqual([["campaign-bdtt-2026"], [undefined]]);
  });

  it("không thử lại khi chưa đăng nhập hoặc không có mã đợt", async () => {
    const unauthorized = vi.fn(async (): Promise<Result> => ({ data: null, unauthorized: true }));
    await loadWithCampaignFallback("real-id", unauthorized);
    expect(unauthorized).toHaveBeenCalledTimes(1);

    const noCampaign = vi.fn(async (): Promise<Result> => ({ data: null, unauthorized: false }));
    await loadWithCampaignFallback(undefined, noCampaign);
    expect(noCampaign).toHaveBeenCalledTimes(1);
  });
});
