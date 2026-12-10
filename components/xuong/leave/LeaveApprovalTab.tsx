"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, EmptyState, SectionSkeleton, Widget, WidgetHeader } from "@/components/ui";
import { formatVnDateTime, monthLabel, type MonthKey } from "@/lib/xuong/leave/calendar";
import type { LeaveApprovalResponse } from "@/lib/xuong/leave/view";
import { ChangeRequestList } from "./LeavePlanTab";
import { fetchJson, PlanStatusBadge, Toast, useToast } from "./shared";

/** Màn Duyệt: tình trạng các đơn vị trong tháng + đề nghị đổi chờ xử lý. */
export const LeaveApprovalTab = ({
  month,
  onOpenUnit,
  onOpenAnnex
}: {
  readonly month: MonthKey;
  readonly onOpenUnit: (unitId: string) => void;
  readonly onOpenAnnex: (unitId: string) => void;
}): React.ReactElement => {
  const [data, setData] = useState<LeaveApprovalResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  const load = useCallback(async (): Promise<void> => {
    const result = await fetchJson<LeaveApprovalResponse>(`/api/xuong/nghi-phep/duyet?thang=${month}`);
    if (!result.ok) {
      setError(result.error);
      setData(null);
      return;
    }
    setError(null);
    setData(result.data);
  }, [month]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  if (error) return <Alert tone="warning">{error}</Alert>;
  if (!data) return <SectionSkeleton label="Đang tải danh sách chờ duyệt…" rows={5} />;

  const pendingRequests = data.changeRequests.filter((item) => item.status === "pending");
  const waitingQd = data.units.filter((item) => item.status === "pending").length;

  return (
    <div className="flex flex-col gap-4">
      <Widget>
        <WidgetHeader
          icon="check"
          subtitle={
            data.isManager
              ? `${waitingQd} đơn vị chờ Quản đốc duyệt · ${pendingRequests.length} đề nghị đổi chờ xử lý`
              : `${pendingRequests.length} đề nghị đổi chờ xử lý`
          }
          title={`Kế hoạch tháng ${monthLabel(month)}`}
          tone="primary"
        />
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] text-left text-[var(--text-muted)]">
                <th className="px-2 py-2 font-semibold">Đơn vị</th>
                <th className="px-2 py-2 font-semibold">Trạng thái</th>
                <th className="px-2 py-2 text-right font-semibold">Đã xác nhận</th>
                <th className="px-2 py-2 text-right font-semibold">Lỗi / nhắc</th>
                <th className="px-2 py-2 font-semibold">Duyệt</th>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {data.units.map((item) => (
                <tr className="border-b border-[var(--line)] align-top" key={item.unit.id}>
                  <td className="px-2 py-2 font-semibold">{item.unit.name}</td>
                  <td className="px-2 py-2">
                    <PlanStatusBadge status={item.status} />
                    {item.returnReason && item.status === "returned" ? (
                      <div className="mt-1 text-xs text-[var(--danger-strong)]">Lý do: {item.returnReason}</div>
                    ) : null}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {item.planId ? `${item.confirmed}/${item.total}` : "—"}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {item.planId ? (
                      <>
                        <span className={item.errors ? "font-bold text-[var(--danger-strong)]" : ""}>{item.errors}</span>
                        {" / "}
                        <span>{item.warnings}</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-2 py-2 text-xs text-[var(--text-muted)]">
                    {item.l1At ? <div>Trưởng ĐV: {item.l1ByName ?? ""} · {formatVnDateTime(item.l1At)}</div> : null}
                    {item.qdAt ? <div>QĐ: {item.qdByName ?? ""} · {formatVnDateTime(item.qdAt)}</div> : null}
                  </td>
                  <td className="px-2 py-2">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Button onClick={() => onOpenUnit(item.unit.id)} size="sm" variant="secondary">
                        Mở bảng
                      </Button>
                      {item.planId ? (
                        <Button onClick={() => onOpenAnnex(item.unit.id)} size="sm" variant="ghost">
                          Phụ lục
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Widget>

      <Widget>
        <WidgetHeader icon="history" subtitle="Đổi ngày sau khi bảng đã duyệt" title="Đề nghị đổi" tone="warning" />
        <div className="mt-3">
          {data.changeRequests.length ? (
            <ChangeRequestList onDone={load} requests={data.changeRequests} toast={toast.show} />
          ) : (
            <EmptyState description="Không có đề nghị đổi trong tháng này." title="Chưa có đề nghị" />
          )}
        </div>
      </Widget>
      <Toast message={toast.message} />
    </div>
  );
};
