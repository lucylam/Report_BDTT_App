import { NextResponse } from "next/server";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { getAuthenticatedDataAdmin, isUuid } from "@/lib/api/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

interface ConfigurationBody {
  readonly expectedVersion?: number;
  readonly planPoints?: readonly {
    readonly date?: string;
    readonly plannedPercent?: number;
  }[];
  readonly scheduleEvents?: readonly {
    readonly code?: string;
    readonly title?: string;
    readonly phase?: string;
    readonly area?: string;
    readonly component?: string;
    readonly note?: string;
    readonly startAt?: string;
    readonly finishAt?: string;
    readonly sortOrder?: number;
  }[];
}

const errorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

const text = (value: unknown, maxLength: number): string =>
  typeof value === "string" ? value.trim().slice(0, maxLength) : "";

export const PUT = async (
  request: Request,
  context: { params: Promise<{ campaignId: string }> }
): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) return errorResponse(forbiddenOriginMessage, 403);
  const { campaignId } = await context.params;
  if (!isUuid(campaignId)) return errorResponse("Mã đợt BDTT không hợp lệ.", 400);
  const supabase = await createServerSupabaseClient();
  if (!supabase) return errorResponse("Chưa cấu hình Supabase server.", 503);
  const auth = await getAuthenticatedDataAdmin(request, supabase);
  if (!auth.ok) return errorResponse(auth.error, auth.status);
  const body = (await request.json().catch(() => null)) as ConfigurationBody | null;
  if (!body || !Number.isInteger(body.expectedVersion)) {
    return errorResponse("Thiếu version của campaign.", 400);
  }

  const planPoints = (body.planPoints ?? []).map((point) => ({
    date: text(point.date, 10),
    plannedPercent: Number(point.plannedPercent)
  }));
  if (
    planPoints.length < 2 ||
    planPoints.some((point) => !/^\d{4}-\d{2}-\d{2}$/.test(point.date) || point.plannedPercent < 0 || point.plannedPercent > 100)
  ) {
    return errorResponse("Đường kế hoạch phải có ít nhất hai mốc ngày/% hợp lệ.", 400);
  }
  const planDates = new Set(planPoints.map((point) => point.date));
  if (planDates.size !== planPoints.length) return errorResponse("Ngày kế hoạch bị trùng.", 400);
  const sortedPlan = [...planPoints].sort((left, right) => left.date.localeCompare(right.date));
  if (sortedPlan.some((point, index) => index > 0 && point.plannedPercent < sortedPlan[index - 1].plannedPercent)) {
    return errorResponse("Phần trăm kế hoạch phải tăng dần theo ngày.", 400);
  }

  const scheduleEvents = (body.scheduleEvents ?? []).map((event, index) => ({
    code: text(event.code, 80),
    title: text(event.title, 500),
    phase: text(event.phase, 30),
    area: text(event.area, 120),
    component: text(event.component, 200),
    note: text(event.note, 1000),
    startAt: text(event.startAt, 40),
    finishAt: text(event.finishAt, 40),
    sortOrder: Number.isInteger(event.sortOrder) ? Number(event.sortOrder) : index
  }));
  if (
    scheduleEvents.length === 0 ||
    scheduleEvents.length > 1000 ||
    scheduleEvents.some((event) =>
      !event.code || !event.title || !event.area ||
      !["dung", "pssr", "khoidong"].includes(event.phase) ||
      Number.isNaN(Date.parse(event.startAt)) ||
      (event.finishAt ? Number.isNaN(Date.parse(event.finishAt)) || event.finishAt < event.startAt : false)
    )
  ) {
    return errorResponse("Lịch BDTT có dòng không hợp lệ.", 400);
  }
  if (new Set(scheduleEvents.map((event) => event.code.toLowerCase())).size !== scheduleEvents.length) {
    return errorResponse("Mã mốc lịch bị trùng.", 400);
  }

  const { data, error } = await supabase.rpc("replace_bdtt_campaign_configuration", {
    p_campaign_id: campaignId,
    p_expected_version: body.expectedVersion,
    p_actor_id: auth.profile.id,
    p_plan_points: sortedPlan,
    p_schedule_events: scheduleEvents
  });
  if (error) {
    const status = error.code === "40001" || error.code === "55000" ? 409 : error.code === "42501" ? 403 : 400;
    return errorResponse(error.message, status);
  }
  return NextResponse.json({ ok: true, result: data });
};
