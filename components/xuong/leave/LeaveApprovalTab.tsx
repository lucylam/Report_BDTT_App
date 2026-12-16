"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, EmptyState, SectionSkeleton, Widget, WidgetHeader } from "@/components/ui";
import { formatVnDateTime, monthLabel, type MonthKey } from "@/lib/xuong/leave/calendar";
import type { LeaveApprovalResponse } from "@/lib/xuong/leave/view";
import { unitHeadTitle } from "@/lib/xuong/permissions";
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
          subtitle={
            data.isManager
              ? `${waitingQd} đơn vị chờ Quản đốc duyệt · ${pendingRequests.length} đề nghị đổi chờ xử lý`
              : `${pendingRequests.length} đề nghị đổi chờ xử lý`
          }
          title={`Kế hoạch tháng ${monthLabel(month)}`}
        />
        <div className="v10-table-wrap mt-3">
          <table className="v10-table min-w-[640px]">
            <thead>
              <tr>
                <th>Đơn vị</th>
                <th>Trạng thái</th>
                <th className="text-right">Đã xác nhận</th>
                <th className="text-right">Lỗi / nhắc</th>
                <th>Duyệt</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.units.map((item) => (
                <tr className="align-top" key={item.unit.id}>
                  <td className="font-semibold">{item.unit.name}</td>
                  <td>
                    <PlanStatusBadge status={item.status} />
                    {item.qdNote && item.status === "approved" ? (
                      <div className="mt-1 text-[0.75rem] text-[var(--text-muted)]">Nhận xét QĐ: {item.qdNote}</div>
                    ) : null}
                    {item.returnReason && item.status === "returned" ? (
                      <div className="mt-1 text-[0.75rem] text-[var(--danger-strong)]">Lý do: {item.returnReason}</div>
                    ) : null}
                  </td>
                  <td className="text-right tabular-nums">
                    {item.planId ? `${item.confirmed}/${item.total}` : "—"}
                  </td>
                  <td className="text-right tabular-nums">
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
                  <td className="text-[0.75rem] text-[var(--text-muted)]">
                    {item.l1At ? <div>{unitHeadTitle(item.unit.id)}: {item.l1ByName ?? ""} · {formatVnDateTime(item.l1At)}</div> : null}
                    {item.qdAt ? <div>QĐ: {item.qdByName ?? ""} · {formatVnDateTime(item.qdAt)}</div> : null}
                  </td>
                  <td>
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

      {data.changeRequests.length ? (
        <ChangeRequestList onDone={load} requests={data.changeRequests} toast={toast.show} />
      ) : (
        <Widget>
          <WidgetHeader subtitle="Đổi ngày sau khi bảng đã duyệt" title="Đề nghị đổi kế hoạch" />
          <EmptyState description="Không có đề nghị đổi trong tháng này." title="Chưa có đề nghị" />
        </Widget>
      )}
      <Toast message={toast.message} />
    </div>
  );
};
