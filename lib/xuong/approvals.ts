/**
 * Luồng duyệt chung (core_approvals, docs/13 mục 3): mọi module ghi "ai gửi/duyệt/trả lại/mở lại lúc nào"
 * vào một bảng; bảng nghiệp vụ chỉ giữ status. Hàm thuần ở đầu file dùng cho cả server và test.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export type ApprovalAction = "submit" | "approve" | "return" | "reject" | "reopen";
/** 1 = trưởng đơn vị, 2 = Quản đốc. */
export type ApprovalLevel = 1 | 2;
export type ApprovalEntity = "lv_plans" | "lv_change_requests" | "wr_reports";

export interface ApprovalRecord {
  readonly entityId: string;
  readonly action: ApprovalAction;
  readonly level: ApprovalLevel | null;
  readonly reason: string | null;
  readonly createdAt: string;
  readonly createdBy: string | null;
}

const RESET_ACTIONS: readonly ApprovalAction[] = ["return", "reopen"];

const byTime = (a: ApprovalRecord, b: ApprovalRecord): number => a.createdAt.localeCompare(b.createdAt);

/** Dòng mới nhất có action (và level nếu truyền), chỉ xét các dòng sau `after` nếu có. */
export const lastApproval = (
  records: readonly ApprovalRecord[],
  action: ApprovalAction,
  options: { readonly level?: ApprovalLevel; readonly after?: ApprovalRecord | null } = {}
): ApprovalRecord | null => {
  let found: ApprovalRecord | null = null;
  for (const record of [...records].sort(byTime)) {
    if (options.after && record.createdAt <= options.after.createdAt) continue;
    if (record.action !== action) continue;
    if (options.level !== undefined && record.level !== options.level) continue;
    found = record;
  }
  return found;
};

/** Lần trả lại / mở lại gần nhất: các lần duyệt trước đó không còn hiệu lực. */
export const lastReset = (records: readonly ApprovalRecord[]): ApprovalRecord | null => {
  let found: ApprovalRecord | null = null;
  for (const record of [...records].sort(byTime)) if (RESET_ACTIONS.includes(record.action)) found = record;
  return found;
};

/** Lần duyệt còn hiệu lực (sau lần trả lại/mở lại gần nhất). */
export const activeApproval = (records: readonly ApprovalRecord[], level?: ApprovalLevel): ApprovalRecord | null =>
  lastApproval(records, "approve", { level, after: lastReset(records) });

// ---------- Đọc / ghi ----------
interface DbApproval {
  readonly entity_id: string;
  readonly action: ApprovalAction;
  readonly level: number | null;
  readonly reason: string | null;
  readonly created_at: string;
  readonly created_by: string | null;
}

const toRecord = (row: DbApproval): ApprovalRecord => ({
  entityId: row.entity_id,
  action: row.action,
  level: row.level === 1 || row.level === 2 ? row.level : null,
  reason: row.reason,
  createdAt: row.created_at,
  createdBy: row.created_by
});

/** Dòng duyệt theo từng thực thể (cũ → mới). */
export const loadApprovals = async (
  supabase: SupabaseClient,
  entity: ApprovalEntity,
  entityIds: readonly string[]
): Promise<Map<string, ApprovalRecord[]>> => {
  const out = new Map<string, ApprovalRecord[]>(entityIds.map((id) => [id, []]));
  const unique = [...new Set(entityIds)];
  if (!unique.length) return out;
  const { data, error } = await supabase
    .from("core_approvals")
    .select("entity_id, action, level, reason, created_at, created_by")
    .eq("entity", entity)
    .in("entity_id", unique)
    .order("created_at");
  if (error) throw new Error(error.message);
  for (const row of (data ?? []) as DbApproval[]) {
    const list = out.get(row.entity_id) ?? [];
    list.push(toRecord(row));
    out.set(row.entity_id, list);
  }
  return out;
};

export interface ApprovalInput {
  readonly entity: ApprovalEntity;
  readonly entityId: string;
  readonly action: ApprovalAction;
  readonly level?: ApprovalLevel | null;
  readonly reason?: string | null;
  readonly actorId: string | null;
  /** ISO; mặc định bây giờ. Truyền vào để khớp với thời điểm ghi bảng nghiệp vụ. */
  readonly at?: string;
}

export const toApprovalRow = (input: ApprovalInput): Record<string, unknown> => {
  const reason = input.reason?.trim() || null;
  if (RESET_ACTIONS.includes(input.action) || input.action === "reject") {
    if (!reason) throw new Error("Thiếu lý do.");
  }
  return {
    entity: input.entity,
    entity_id: input.entityId,
    action: input.action,
    level: input.level ?? null,
    reason,
    created_by: input.actorId,
    ...(input.at ? { created_at: input.at } : {})
  };
};

/** Ghi một bước duyệt. Gọi ngay sau khi đổi status của bảng nghiệp vụ (cùng route server). */
export const recordApproval = async (
  supabase: SupabaseClient,
  input: ApprovalInput
): Promise<{ readonly error: string | null }> => {
  const { error } = await supabase.from("core_approvals").insert(toApprovalRow(input));
  return { error: error ? error.message : null };
};
