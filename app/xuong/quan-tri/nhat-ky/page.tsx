"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Badge, Button, Dialog, EmptyState, Icon, SectionSkeleton, Widget, WidgetHeader } from "@/components/ui";
import { V10PillTabs } from "@/components/v10/V10Visuals";
import { XuongShell } from "@/components/xuong/XuongShell";
import { useXuongWorkspace } from "@/components/xuong/XuongWorkspace";

interface AuditEntryItem {
  readonly id: number;
  readonly at: string;
  readonly actorId: string | null;
  readonly actorName: string;
  readonly entity: string;
  readonly entityId: string;
  readonly action: string;
  readonly oldValue: unknown;
  readonly newValue: unknown;
  readonly reason: string | null;
}

interface AuditResponse {
  readonly ok: boolean;
  readonly error?: string;
  readonly fullWorkshopScope: boolean;
  readonly entries: readonly AuditEntryItem[];
}

type EntityTab = "all" | "auth_account" | "core_role_assignments" | "leave" | "weekly";

const ENTITY_LABELS: Readonly<Record<string, string>> = {
  auth_account: "Tài khoản",
  core_role_assignments: "Vai trò & phân quyền",
  lv_plans: "Bảng tháng nghỉ phép",
  lv_plan_rows: "Chi tiết nghỉ phép",
  lv_change_requests: "Đề nghị đổi phép",
  wr_reports: "Báo cáo tuần đội",
  pr_reports: "Báo cáo tuần Xưởng"
};

const ACTION_TONE: Readonly<Record<string, "success" | "danger" | "warning" | "info" | "neutral">> = {
  grant_role: "success",
  unlock_account: "success",
  approve: "success",
  approveL1: "success",
  approveL2: "success",
  revoke_role: "danger",
  lock_account: "danger",
  reset_password: "warning",
  return: "danger",
  reopen: "warning",
  submit: "info"
};

const formatDateTime = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("vi-VN");
};

const normalize = (value: string): string =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

const XuongAuditLogPage = (): React.ReactElement => {
  const { state: me } = useXuongWorkspace();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AuditResponse | null>(null);
  const [tab, setTab] = useState<EntityTab>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<AuditEntryItem | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const response = await fetch("/api/xuong/quan-tri/nhat-ky", { cache: "no-store" });
      const payload = (await response.json().catch(() => null)) as AuditResponse | null;
      if (!response.ok || !payload?.ok) {
        setError(payload?.error || "Không tải được nhật ký thay đổi.");
        setData(null);
      } else {
        setError(null);
        setData(payload);
      }
    } catch {
      setError("Mất kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (me.status !== "ready") return;
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load, me.status]);

  const filtered = useMemo(() => {
    const entries = data?.entries ?? [];
    const term = normalize(query.trim());
    return entries.filter((entry) => {
      if (tab === "auth_account" && entry.entity !== "auth_account") return false;
      if (tab === "core_role_assignments" && entry.entity !== "core_role_assignments") return false;
      if (tab === "leave" && !entry.entity.startsWith("lv_")) return false;
      if (tab === "weekly" && !entry.entity.startsWith("wr_") && !entry.entity.startsWith("pr_")) return false;
      if (!term) return true;
      return normalize(
        `${entry.actorName} ${entry.entity} ${ENTITY_LABELS[entry.entity] ?? ""} ${entry.action} ${entry.reason ?? ""} ${entry.entityId}`
      ).includes(term);
    });
  }, [data, query, tab]);

  return (
    <XuongShell
      description="Lịch sử thao tác quan trọng toàn Xưởng (chỉ đọc, không thể sửa hoặc xóa)."
      title="Nhật ký thay đổi"
    >
      {() => (
        <div className="flex flex-col gap-4">
          {loading && !data ? <SectionSkeleton label="Đang tải nhật ký thay đổi…" rows={6} variant="table" /> : null}
          {error ? <Alert tone="danger">{error}</Alert> : null}

          {data ? (
            <Widget>
              <WidgetHeader
                action={
                  <Button onClick={() => void load()} size="sm" variant="secondary">
                    Làm mới
                  </Button>
                }
                icon="history"
                subtitle={`${filtered.length} bản ghi · ${data.fullWorkshopScope ? "Phạm vi toàn Xưởng" : "Phạm vi đơn vị mình"}`}
                title="Dòng sự kiện kiểm toán (Audit Log)"
              />

              <div className="v10-toolbar mt-3 justify-between">
                <V10PillTabs
                  activeKey={tab}
                  ariaLabel="Lọc theo phân hệ"
                  items={[
                    { key: "all", label: "Tất cả" },
                    { key: "auth_account", label: "Tài khoản" },
                    { key: "core_role_assignments", label: "Vai trò" },
                    { key: "leave", label: "Kế hoạch làm việc" },
                    { key: "weekly", label: "Báo cáo tuần" }
                  ]}
                  onChange={(k) => setTab(k as EntityTab)}
                  size="sm"
                />
                <label className="v10-input v10-input-group relative flex h-9 w-full items-center gap-2 px-3 sm:w-72">
                  <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--text-soft)]" name="search" strokeWidth={1.9} />
                  <input
                    className="min-w-0 flex-1 border-0 bg-transparent text-[0.8125rem] font-medium placeholder:text-[var(--text-soft)] focus:outline-none"
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm người thao tác, hành động, lý do…"
                    type="search"
                    value={query}
                  />
                </label>
              </div>

              {filtered.length === 0 ? (
                <div className="mt-4">
                  <EmptyState description="Chưa có bản ghi nào khớp điều kiện lọc." title="Trống" />
                </div>
              ) : (
                <>
                  <ul className="mt-3 space-y-2.5 md:hidden">
                    {filtered.map((item) => (
                      <li className="v10-subcard p-3.5" key={item.id}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={ACTION_TONE[item.action] ?? "neutral"}>{item.action}</Badge>
                            <span className="text-[0.7812rem] font-medium text-[var(--text-muted)]">
                              {ENTITY_LABELS[item.entity] ?? item.entity}
                            </span>
                          </div>
                          <span className="tabular-nums text-[0.7188rem] text-[var(--text-soft)]">
                            {formatDateTime(item.at)}
                          </span>
                        </div>
                        <p className="mt-2 text-[0.8438rem] font-semibold text-[var(--foreground)]">
                          {item.actorName}
                          {item.actorId ? (
                            <span className="ml-1.5 text-[0.75rem] font-normal text-[var(--text-soft)]">{item.actorId}</span>
                          ) : null}
                        </p>
                        <p className="mt-1 break-words text-[0.8125rem] text-[var(--text-muted)]">
                          {item.reason || "—"}
                        </p>
                        <div className="mt-2.5 flex justify-end border-t border-[var(--v10-card-outer-ring)] pt-2">
                          <Button onClick={() => setSelected(item)} size="sm" variant="secondary">
                            Xem đối chiếu
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>

                  <div className="v10-table-wrap mt-3 hidden md:block">
                    <table className="v10-table">
                      <thead>
                        <tr>
                          <th>Thời gian</th>
                          <th>Người thực hiện</th>
                          <th>Phân hệ</th>
                          <th>Hành động</th>
                          <th>Lý do / Ghi chú</th>
                          <th className="text-right">Chi tiết</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((item) => (
                          <tr key={item.id}>
                            <td className="tabular-nums text-[0.7812rem] text-[var(--text-muted)]">
                              {formatDateTime(item.at)}
                            </td>
                            <td>
                              <span className="font-semibold text-[var(--foreground)]">{item.actorName}</span>
                              {item.actorId ? (
                                <span className="ml-1.5 text-[0.75rem] text-[var(--text-soft)]">{item.actorId}</span>
                              ) : null}
                            </td>
                            <td className="text-[0.8125rem] text-[var(--text-muted)]">
                              {ENTITY_LABELS[item.entity] ?? item.entity}
                            </td>
                            <td>
                              <Badge tone={ACTION_TONE[item.action] ?? "neutral"}>{item.action}</Badge>
                            </td>
                            <td className="max-w-xs break-words text-[0.8125rem] text-[var(--foreground)]">
                              {item.reason || "—"}
                            </td>
                            <td className="text-right">
                              <Button onClick={() => setSelected(item)} size="sm" variant="ghost">
                                Xem đối chiếu
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Widget>
          ) : null}

          {selected ? (
            <Dialog
              className="sm:max-w-xl"
              description={`${selected.actorName} · ${formatDateTime(selected.at)}`}
              onClose={() => setSelected(null)}
              title={`Chi tiết thay đổi #${selected.id}`}
            >
              <div className="flex flex-col gap-3 text-[0.8125rem]">
                <div className="v10-subcard p-3">
                  <p className="text-[0.7188rem] font-semibold uppercase tracking-[0.04em] text-[var(--text-soft)]">Thông tin chung</p>
                  <p className="mt-1">
                    <b>Phân hệ:</b> {ENTITY_LABELS[selected.entity] ?? selected.entity} ({selected.entity})
                  </p>
                  <p>
                    <b>Mã đối tượng:</b> <span className="font-mono">{selected.entityId}</span>
                  </p>
                  <p>
                    <b>Hành động:</b> {selected.action}
                  </p>
                  <p>
                    <b>Lý do:</b> {selected.reason || "—"}
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="v10-subcard p-3">
                    <p className="text-[0.7188rem] font-semibold uppercase tracking-[0.04em] text-[var(--text-soft)]">Giá trị cũ</p>
                    <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap break-all font-mono text-[0.75rem] text-[var(--text-muted)]">
                      {selected.oldValue === null ? "Không có" : JSON.stringify(selected.oldValue, null, 2)}
                    </pre>
                  </div>
                  <div className="v10-subcard p-3">
                    <p className="text-[0.7188rem] font-semibold uppercase tracking-[0.04em] text-[var(--v10-emerald-text)]">Giá trị mới</p>
                    <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap break-all font-mono text-[0.75rem] text-[var(--foreground)]">
                      {selected.newValue === null ? "Không có" : JSON.stringify(selected.newValue, null, 2)}
                    </pre>
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button onClick={() => setSelected(null)} variant="secondary">
                    Đóng
                  </Button>
                </div>
              </div>
            </Dialog>
          ) : null}
        </div>
      )}
    </XuongShell>
  );
};

export default XuongAuditLogPage;
