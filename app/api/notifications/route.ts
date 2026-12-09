import { after, NextResponse } from "next/server";
import { getAuthenticatedAccount } from "@/lib/api/session";
import {
  createDueBdttReminderNotifications,
  getFirstBdttTaskStartDate,
  isBdttReminderNotificationVisible
} from "@/lib/api/bdttReminderNotifications";
import { getActiveBdttTrialRun } from "@/lib/api/demoMode";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import type { AppNotification } from "@/lib/notifications";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isGlobalReadOnlyAccount } from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface DbNotification {
  readonly id: string;
  readonly module: string;
  readonly event_type: string;
  readonly entity_id: string | null;
  readonly href: string | null;
  readonly title: string;
  readonly message: string;
  readonly read_at: string | null;
  readonly created_at: string;
}

interface ReadNotificationsBody {
  readonly notificationIds?: readonly string[];
  readonly markAll?: boolean;
}

const toErrorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const getContext = async (request: Request) => {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return { ok: false as const, response: toErrorResponse("Chua cau hinh Supabase server env cho thong bao.", 503) };
  }
  const auth = await getAuthenticatedAccount(request, supabase);
  if (!auth.ok) {
    return { ok: false as const, response: toErrorResponse(auth.error, auth.status) };
  }
  return { ok: true as const, supabase, profile: auth.profile, account: auth.account };
};

const getActiveCampaignId = async (
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>
): Promise<string | null> => {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("bdtt_campaigns")
    .select("id")
    .eq("status", "active")
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.id ? String(data.id) : null;
};

interface BdttNotificationScope {
  readonly activeCampaignId: string | null;
  readonly trialRun: Awaited<ReturnType<typeof getActiveBdttTrialRun>> | null;
  readonly firstTaskStartDate: string | null | undefined;
}

// Đợt đang chạy, chế độ thử, ngày bắt đầu task đầu tiên: dữ liệu chung, ít đổi.
// Giữ 60 giây trong bộ nhớ hàm để mỗi lượt đọc chuông không phải hỏi lại DB 3 lần.
const SCOPE_CACHE_MS = 60_000;
let scopeCache: { readonly at: number; readonly value: BdttNotificationScope } | null = null;

const loadBdttNotificationScope = async (
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>
): Promise<BdttNotificationScope> => {
  if (scopeCache && Date.now() - scopeCache.at < SCOPE_CACHE_MS) return scopeCache.value;
  const activeCampaignId = await getActiveCampaignId(supabase);
  const trialRun = activeCampaignId
    ? await getActiveBdttTrialRun(supabase, activeCampaignId)
    : null;
  let firstTaskStartDate: string | null | undefined;
  if (activeCampaignId) {
    try {
      firstTaskStartDate = await getFirstBdttTaskStartDate(
        supabase,
        trialRun?.id ?? null,
        activeCampaignId
      );
    } catch (error) {
      console.error(
        "[api/notifications.first-task-start]",
        error instanceof Error ? error.message : error
      );
    }
  }
  const value: BdttNotificationScope = { activeCampaignId, trialRun, firstTaskStartDate };
  scopeCache = { at: Date.now(), value };
  return value;
};

// Tạo nhắc việc chạy SAU khi đã trả lời (after), và mỗi người chỉ kiểm tối đa 5 phút/lần
// trên cùng một phiên bản hàm. Nhắc việc có id cố định nên chạy lặp vẫn không tạo trùng.
const REMINDER_CHECK_INTERVAL_MS = 5 * 60_000;
const lastReminderCheckByProfile = new Map<string, number>();

const shouldCheckReminders = (profileId: string): boolean => {
  const now = Date.now();
  const last = lastReminderCheckByProfile.get(profileId) ?? 0;
  if (now - last < REMINDER_CHECK_INTERVAL_MS) return false;
  lastReminderCheckByProfile.set(profileId, now);
  if (lastReminderCheckByProfile.size > 2_000) lastReminderCheckByProfile.clear();
  return true;
};

export const GET = async (request: Request): Promise<NextResponse> => {
  const context = await getContext(request);
  if (!context.ok) return context.response;
  const { activeCampaignId, trialRun, firstTaskStartDate } = await loadBdttNotificationScope(
    context.supabase
  );
  if (
    activeCampaignId &&
    firstTaskStartDate !== undefined &&
    !isGlobalReadOnlyAccount(context.account) &&
    shouldCheckReminders(context.profile.id)
  ) {
    const { supabase, profile } = context;
    after(async () => {
      try {
        await createDueBdttReminderNotifications(
          supabase,
          profile,
          trialRun,
          firstTaskStartDate,
          activeCampaignId
        );
      } catch (error) {
        console.error(
          "[api/notifications.bdtt-reminders]",
          error instanceof Error ? error.message : error
        );
      }
    });
  }
  const visibilityFilter = !activeCampaignId
    ? "module.eq.am"
    : trialRun
      ? `module.eq.am,and(module.eq.bdtt,campaign_id.eq.${activeCampaignId},trial_run_id.eq.${trialRun.id})`
      : `module.eq.am,and(module.eq.bdtt,campaign_id.eq.${activeCampaignId},trial_run_id.is.null)`;

  const query = context.supabase
    .from("app_notifications")
    .select("id, module, event_type, entity_id, href, title, message, read_at, created_at")
    .eq("recipient_id", context.profile.id)
    .or(visibilityFilter)
    .order("created_at", { ascending: false })
    .limit(50);
  let { data, error } = await query;
  if (error?.message.toLowerCase().includes("href")) {
    const fallback = await context.supabase
      .from("app_notifications")
      .select("id, module, event_type, entity_id, title, message, read_at, created_at")
      .eq("recipient_id", context.profile.id)
      .or(visibilityFilter)
      .order("created_at", { ascending: false })
      .limit(50);
    data = (fallback.data ?? []).map((row) => ({ ...row, href: null }));
    error = fallback.error;
  }
  if (error) {
    const missingMigration = error.message.toLowerCase().includes("app_notifications");
    return toErrorResponse(
      missingMigration
        ? "Chua ap dung migration 20260717_am_workflow.sql cho thong bao."
        : error.message,
      missingMigration ? 503 : 500
    );
  }

  const visibleRows = ((data ?? []) as DbNotification[]).filter(
    (notification) =>
      firstTaskStartDate === undefined ||
      notification.module !== "bdtt" ||
      isBdttReminderNotificationVisible({
        eventType: notification.event_type,
        createdAt: notification.created_at,
        firstTaskStartDate
      })
  );
  const notifications: AppNotification[] = visibleRows.map(
    (notification) => ({
      id: notification.id,
      module: notification.module,
      eventType: notification.event_type,
      entityId: notification.entity_id ?? undefined,
      href: notification.href ?? undefined,
      title: notification.title,
      message: notification.message,
      readAt: notification.read_at ?? undefined,
      createdAt: notification.created_at
    })
  );
  return NextResponse.json({ ok: true, notifications });
};

export const POST = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) {
    return toErrorResponse(forbiddenOriginMessage, 403);
  }
  const context = await getContext(request);
  if (!context.ok) return context.response;
  const body = (await request.json()) as ReadNotificationsBody;
  const ids = [...new Set(body.notificationIds ?? [])].filter((id) => uuidPattern.test(id));
  if (!body.markAll && ids.length === 0) {
    return toErrorResponse("Danh sach thong bao khong hop le.", 400);
  }

  let query = context.supabase
    .from("app_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", context.profile.id)
    .is("read_at", null);
  if (!body.markAll) {
    query = query.in("id", ids);
  } else {
    const activeCampaignId = await getActiveCampaignId(context.supabase);
    query = activeCampaignId
      ? query.or(`module.eq.am,and(module.eq.bdtt,campaign_id.eq.${activeCampaignId})`)
      : query.eq("module", "am");
  }
  const { error } = await query;
  if (error) return toErrorResponse(error.message, 500);
  return NextResponse.json({ ok: true });
};
