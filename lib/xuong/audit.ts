import type { SupabaseClient } from "@supabase/supabase-js";

/** Một dòng nhật ký core_audit_log (ai, thực thể, hành động, cũ → mới, lý do). */
export interface XuongAuditEntry {
  readonly actorId: string | null;
  readonly entity: string;
  readonly entityId: string;
  readonly action: string;
  readonly oldValue?: unknown;
  readonly newValue?: unknown;
  readonly reason?: string | null;
}

export interface XuongAuditRow {
  readonly created_by: string | null;
  readonly entity: string;
  readonly entity_id: string;
  readonly action: string;
  readonly old_value: unknown;
  readonly new_value: unknown;
  readonly reason: string | null;
}

export const toAuditRow = (entry: XuongAuditEntry): XuongAuditRow => {
  const entity = entry.entity.trim();
  const entityId = entry.entityId.trim();
  const action = entry.action.trim();
  if (!entity || !entityId || !action) {
    throw new Error("Nhật ký thiếu thực thể, mã hoặc hành động.");
  }
  return {
    created_by: entry.actorId,
    entity,
    entity_id: entityId,
    action,
    old_value: entry.oldValue ?? null,
    new_value: entry.newValue ?? null,
    reason: entry.reason?.trim() || null
  };
};

/** Ghi nhật ký. Gọi từ API server (service role) ngay sau thao tác ghi. */
export const writeXuongAudit = async (
  supabase: SupabaseClient,
  entries: XuongAuditEntry | readonly XuongAuditEntry[]
): Promise<{ readonly error: string | null }> => {
  const rows = (Array.isArray(entries) ? entries : [entries]).map(toAuditRow);
  if (rows.length === 0) return { error: null };
  const { error } = await supabase.from("core_audit_log").insert(rows);
  return { error: error ? error.message : null };
};
