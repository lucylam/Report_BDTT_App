import { NextResponse } from "next/server";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { getXuongContext, type XuongContextResult } from "@/lib/xuong/actor";
import { dateToMonth, isMonthKey, type MonthKey } from "@/lib/xuong/leave/calendar";
import { leaveErrorResponse } from "@/lib/xuong/leave/server";
import { getXuongToday } from "@/lib/xuong/permissions";

export type XuongOkContext = Extract<XuongContextResult, { ok: true }>;

export const jsonError = (status: number, error: string): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Bọc route: kiểm CSRF cho method ghi, dựng người dùng Xưởng, bắt lỗi DB thành thông báo tiếng Việt. */
export const withXuong = async (
  request: Request,
  handler: (context: XuongOkContext) => Promise<NextResponse>
): Promise<NextResponse> => {
  if (MUTATING_METHODS.has(request.method.toUpperCase()) && !isAllowedRequestOrigin(request)) {
    return jsonError(403, forbiddenOriginMessage);
  }
  const context = await getXuongContext(request);
  if (!context.ok) return jsonError(context.status, context.error);
  try {
    return await handler(context);
  } catch (error) {
    const response = leaveErrorResponse(error);
    return jsonError(response.status, response.error);
  }
};

/** Tháng từ query ?thang=yyyy-mm; mặc định tháng sau (đang lập kế hoạch) theo giờ VN. */
export const monthFromQuery = (value: string | null, fallback?: MonthKey): MonthKey | null => {
  if (!value) return fallback ?? dateToMonth(getXuongToday());
  return isMonthKey(value) ? value : null;
};

export const readJson = async <T>(request: Request): Promise<T | null> => {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
};

export const isIsoDate = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

export const asText = (value: unknown, max = 2000): string =>
  typeof value === "string" ? value.slice(0, max) : "";
