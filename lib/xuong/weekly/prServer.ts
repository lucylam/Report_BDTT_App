/**
 * Đọc/ghi Báo cáo tuần cấp Xưởng (pr_reports) trên Supabase.
 * Quy trình: Tổng hợp rà câu chữ → Chuyển Quản đốc → Quản đốc nhận xét & Duyệt chốt (snapshot).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { writeXuongAudit } from "@/lib/xuong/audit";
import type { XuongActor } from "@/lib/xuong/types";
import { xuongTransitionError, type XuongWeeklyAction } from "@/lib/xuong/weekly/access";
import { WeeklyDbError, WeeklyUserError } from "@/lib/xuong/weekly/server";
import type { PrReportRecord, PrReportStatus } from "@/lib/xuong/weekly/types";
import type { XuongWeekView } from "@/lib/xuong/weekly/compute";
import { weekMonday, type IsoWeek } from "@/lib/xuong/weekly/week";

interface DbPrRow {
  readonly id: string;
  readonly iso_week: IsoWeek;
  readonly status: PrReportStatus;
  readonly backlog_text: string;
  readonly highlights: string;
  readonly qd_comment: string;
  readonly submitted_by: string | null;
  readonly submitted_at: string | null;
  readonly approved_by: string | null;
  readonly approved_at: string | null;
  readonly snapshot: unknown;
}

const PR_COLS =
  "id, iso_week, status, backlog_text, highlights, qd_comment, submitted_by, submitted_at, approved_by, approved_at, snapshot";

const isMissingPrSchema = (msg: string): boolean => /pr_reports/i.test(msg) && /does not exist|schema cache|not find/i.test(msg);

export const loadPrReport = async (
  supabase: SupabaseClient,
  week: IsoWeek,
  names: Readonly<Record<string, string>>
): Promise<PrReportRecord | null> => {
  const res = await supabase.from("pr_reports").select(PR_COLS).eq("iso_week", week).maybeSingle();
  if (res.error) {
    if (isMissingPrSchema(res.error.message)) return null;
    throw new WeeklyDbError(res.error.message);
  }
  const row = res.data as DbPrRow | null;
  if (!row) return null;
  const name = (id: string | null): string | null => (id ? (names[id] ?? id) : null);
  return {
    id: row.id,
    week: row.iso_week,
    status: row.status,
    backlogText: row.backlog_text ?? "",
    highlights: row.highlights ?? "",
    qdComment: row.qd_comment ?? "",
    submittedByName: name(row.submitted_by),
    submittedAt: row.submitted_at,
    approvedByName: name(row.approved_by),
    approvedAt: row.approved_at,
    frozen: row.status === "da_gui" && Boolean(row.snapshot)
  };
};

/** Tuần có báo cáo Xưởng đã được Quản đốc duyệt & chốt, mới nhất trước. */
export const loadApprovedPrWeeks = async (supabase: SupabaseClient): Promise<IsoWeek[]> => {
  const res = await supabase.from("pr_reports").select("iso_week").eq("status", "da_gui").order("iso_week", { ascending: false }).limit(200);
  if (res.error) {
    if (isMissingPrSchema(res.error.message)) return [];
    throw new WeeklyDbError(res.error.message);
  }
  return [...new Set((res.data as { iso_week: IsoWeek }[]).map((r) => r.iso_week))];
};

/** Số liệu Xưởng đã chốt lúc Quản đốc duyệt (snapshot.view), null nếu chưa có. */
export const loadPrSnapshotView = async (supabase: SupabaseClient, week: IsoWeek): Promise<XuongWeekView | null> => {
  const res = await supabase.from("pr_reports").select("status, snapshot").eq("iso_week", week).maybeSingle();
  if (res.error) {
    if (isMissingPrSchema(res.error.message)) return null;
    throw new WeeklyDbError(res.error.message);
  }
  const row = res.data as { status: PrReportStatus; snapshot: { view?: XuongWeekView } | null } | null;
  return row?.status === "da_gui" && row.snapshot?.view ? row.snapshot.view : null;
};

export const savePrDraft = async (
  supabase: SupabaseClient,
  actor: XuongActor,
  week: IsoWeek,
  patch: { readonly backlogText?: string; readonly highlights?: string; readonly qdComment?: string }
): Promise<void> => {
  const curRes = await supabase.from("pr_reports").select("id, status").eq("iso_week", week).maybeSingle();
  if (curRes.error) throw new WeeklyDbError(curRes.error.message);
  const cur = curRes.data as { id: string; status: PrReportStatus } | null;
  if (cur?.status === "da_gui") {
    throw new WeeklyUserError("Báo cáo Xưởng tuần này đã duyệt và chốt. Muốn sửa: trả lại trước.", 409);
  }
  const now = new Date().toISOString();
  const values: Record<string, unknown> = {
    iso_week: week,
    week_start: weekMonday(week),
    updated_at: now
  };
  if (patch.backlogText !== undefined) values.backlog_text = patch.backlogText;
  if (patch.highlights !== undefined) values.highlights = patch.highlights;
  if (patch.qdComment !== undefined) values.qd_comment = patch.qdComment;

  const saved = await supabase.from("pr_reports").upsert(values, { onConflict: "iso_week" }).select("id").single();
  if (saved.error || !saved.data) throw new WeeklyDbError(saved.error?.message ?? "Không lưu được báo cáo Xưởng.");
  await writeXuongAudit(supabase, {
    actorId: actor.employeeId,
    entity: "pr_reports",
    entityId: (saved.data as { id: string }).id,
    action: "save_workshop_draft",
    newValue: { week }
  });
};

export const applyPrAction = async (
  supabase: SupabaseClient,
  actor: XuongActor,
  week: IsoWeek,
  action: XuongWeeklyAction,
  snapshotPayload: unknown
): Promise<void> => {
  const now = new Date().toISOString();
  const ensure = await supabase
    .from("pr_reports")
    .upsert({ iso_week: week, week_start: weekMonday(week), updated_at: now }, { onConflict: "iso_week" })
    .select("id, status")
    .single();
  if (ensure.error || !ensure.data) throw new WeeklyDbError(ensure.error?.message ?? "Không tạo được báo cáo Xưởng.");
  const cur = ensure.data as { id: string; status: PrReportStatus };
  const err = xuongTransitionError(action, cur.status);
  if (err) throw new WeeklyUserError(err, 409);

  const patch: Record<string, unknown> = { updated_at: now };
  if (action === "chuyen_qd") {
    patch.status = "cho_qd";
    patch.submitted_by = actor.employeeId;
    patch.submitted_at = now;
  } else if (action === "duyet") {
    patch.status = "da_gui";
    patch.approved_by = actor.employeeId;
    patch.approved_at = now;
    patch.snapshot = { ...(snapshotPayload as Record<string, unknown>), frozenAt: now };
  } else {
    patch.status = "nhap";
  }

  const up = await supabase.from("pr_reports").update(patch).eq("id", cur.id).eq("status", cur.status).select("id");
  if (up.error) throw new WeeklyDbError(up.error.message);
  if (!up.data?.length) throw new WeeklyUserError("Báo cáo Xưởng vừa được người khác cập nhật. Tải lại trang.", 409);

  await writeXuongAudit(supabase, {
    actorId: actor.employeeId,
    entity: "pr_reports",
    entityId: cur.id,
    action,
    oldValue: { status: cur.status },
    newValue: { status: patch.status }
  });
};
