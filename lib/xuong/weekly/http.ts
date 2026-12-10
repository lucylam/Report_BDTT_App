import { NextResponse } from "next/server";
import { getXuongContext, type XuongContextResult } from "@/lib/xuong/actor";
import { getXuongToday } from "@/lib/xuong/permissions";
import { weeklyErrorResponse } from "@/lib/xuong/weekly/server";
import { isIsoWeek, isoWeekOf, type IsoWeek } from "@/lib/xuong/weekly/week";

export type WeeklyOkContext = Extract<XuongContextResult, { ok: true }>;

export const jsonError = (status: number, error: string): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

/** Bọc route báo cáo tuần: dựng người dùng Xưởng, bắt lỗi thành thông báo tiếng Việt. */
export const withWeekly = async (
  request: Request,
  handler: (context: WeeklyOkContext) => Promise<NextResponse>
): Promise<NextResponse> => {
  const context = await getXuongContext(request);
  if (!context.ok) return jsonError(context.status, context.error);
  try {
    return await handler(context);
  } catch (error) {
    const response = weeklyErrorResponse(error);
    return jsonError(response.status, response.error);
  }
};

export const currentIsoWeek = (): IsoWeek => isoWeekOf(getXuongToday());

/** ?tuan=yyyy-Www; trống → null (route tự chọn tuần mặc định); sai → "invalid". */
export const weekFromQuery = (value: string | null): IsoWeek | null | "invalid" => {
  if (!value) return null;
  return isIsoWeek(value) ? value : "invalid";
};
