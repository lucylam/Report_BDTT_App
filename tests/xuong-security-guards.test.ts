import { afterEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { isTestFeatureEnabled } from "@/components/xuong/XuongTestBar";
import { withXuong } from "@/lib/xuong/leave/http";
import { withWeekly } from "@/lib/xuong/weekly/http";

const makeRequest = (method: string, headers: Record<string, string>): Request =>
  new Request("https://bdtt.example.com/api/xuong/bao-cao-tuan/cong-viec", {
    method,
    headers
  });

describe("Chống CSRF cho API ghi /api/xuong/*", () => {
  it("withWeekly chặn mọi method ghi khi sec-fetch-site là cross-site", async () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const res = await withWeekly(
        makeRequest(method, {
          host: "bdtt.example.com",
          origin: "https://bdtt.example.com",
          "sec-fetch-site": "cross-site"
        }),
        async () => NextResponse.json({ ok: true })
      );
      expect(res.status).toBe(403);
      const body = (await res.json()) as { ok: boolean; error: string };
      expect(body.ok).toBe(false);
    }
  });

  it("withXuong chặn method ghi khi origin không khớp host", async () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const res = await withXuong(
        makeRequest(method, {
          host: "bdtt.example.com",
          origin: "https://evil.example.net",
          "sec-fetch-site": "same-origin"
        }),
        async () => NextResponse.json({ ok: true })
      );
      expect(res.status).toBe(403);
      const body = (await res.json()) as { ok: boolean; error: string };
      expect(body.ok).toBe(false);
    }
  });
});

describe("Khóa Chế độ Test (/xuong/test) trên Production", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("tắt mặc định khi NODE_ENV là production và không bật cờ NEXT_PUBLIC_XUONG_TEST_MODE", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_XUONG_TEST_MODE", "");
    expect(isTestFeatureEnabled()).toBe(false);
  });

  it("cho phép bật khi đặt rõ NEXT_PUBLIC_XUONG_TEST_MODE=1", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_XUONG_TEST_MODE", "1");
    expect(isTestFeatureEnabled()).toBe(true);
  });

  it("bật mặc định ở môi trường phát triển", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_XUONG_TEST_MODE", "");
    expect(isTestFeatureEnabled()).toBe(true);
  });
});
