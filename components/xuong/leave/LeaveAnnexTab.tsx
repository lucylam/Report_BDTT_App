"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, EmptyState, Input, SectionSkeleton, Widget, WidgetHeader } from "@/components/ui";
import { annexFileName, buildAnnexHtml, buildAnnexTsv, type AnnexRow } from "@/lib/xuong/leave/annex";
import { monthLabel, type MonthKey } from "@/lib/xuong/leave/calendar";
import { leaveBalanceFromBase } from "@/lib/xuong/leave/sums";
import type { LeavePlanResponse } from "@/lib/xuong/leave/view";
import { fetchJson, PlanStatusBadge, Toast, useToast } from "./shared";
import styles from "./leave.module.css";

/** Phụ lục tờ trình (docs/04): xem trước trong iframe, Xuất PDF bằng hộp in, sao chép TSV dán Excel. */
export const LeaveAnnexTab = ({
  month,
  unitId,
  onUnitChange
}: {
  readonly month: MonthKey;
  readonly unitId: string | null;
  readonly onUnitChange: (unitId: string) => void;
}): React.ReactElement => {
  const [data, setData] = useState<LeavePlanResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toTrinh, setToTrinh] = useState("");
  const frameRef = useRef<HTMLIFrameElement>(null);
  const toast = useToast();

  const load = useCallback(async (): Promise<void> => {
    const query = new URLSearchParams({ thang: month });
    if (unitId) query.set("donVi", unitId);
    const result = await fetchJson<LeavePlanResponse>(`/api/xuong/nghi-phep/bang?${query.toString()}`);
    if (!result.ok) {
      setError(result.error);
      setData(null);
      return;
    }
    setError(null);
    setData(result.data);
    setToTrinh(result.data.plan?.toTrinhNo ?? "");
  }, [month, unitId]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const annex = useMemo(() => {
    if (!data?.plan) return null;
    const codes = data.codes;
    const rows: AnnexRow[] = data.rows.map((row) => ({
      person: row.person,
      cells: row.cells,
      note: row.note,
      balance: row.balanceBase ? leaveBalanceFromBase(row.balanceBase, row.cells, codes) : null
    }));
    const status = data.plan.status;
    const input = {
      unitId: data.unit.id,
      unitShortName: data.unit.shortName,
      month: data.month as MonthKey,
      toTrinhNo: data.plan.toTrinhNo,
      draft: !(status === "pending" || status === "approved"),
      holidays: new Set(data.holidays.map((item) => item.day)),
      codes,
      rows
    };
    return { html: buildAnnexHtml(input), tsv: buildAnnexTsv(input), fileName: annexFileName(data.unit.shortName, input.month) };
  }, [data]);

  if (error) return <Alert tone="warning">{error}</Alert>;
  if (!data) return <SectionSkeleton label="Đang tải phụ lục…" rows={5} variant="table" />;
  if (!data.permissions.exportAnnex) {
    return <Alert tone="info">Phụ lục do trưởng đơn vị và Quản đốc xuất.</Alert>;
  }

  const saveToTrinh = async (): Promise<void> => {
    if (!data.plan) return;
    const value = toTrinh.trim();
    if (value === (data.plan.toTrinhNo ?? "")) return;
    const result = await fetchJson("/api/xuong/nghi-phep/bang/hanh-dong", {
      method: "POST",
      body: JSON.stringify({ planId: data.plan.id, action: "setToTrinh", toTrinhNo: value })
    });
    if (!result.ok) {
      toast.show(result.error);
      return;
    }
    toast.show("Đã lưu số tờ trình");
    await load();
  };

  const print = (): void => {
    const win = frameRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  const copy = async (): Promise<void> => {
    if (!annex) return;
    try {
      await navigator.clipboard.writeText(annex.tsv);
      toast.show("Đã chép bảng, dán vào Excel");
    } catch {
      toast.show("Trình duyệt chặn sao chép");
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Widget>
        <WidgetHeader
          icon="calendar"
          subtitle={annex?.fileName}
          title={`Phụ lục tờ trình · ${data.unit.name} · tháng ${monthLabel(data.month)}`}
          tone="primary"
        />
        <div className="mt-3 flex flex-wrap items-end gap-2">
          {data.units.length > 1 ? (
            <div aria-label="Chọn đơn vị" className="flex flex-wrap gap-1.5" role="group">
              {data.units.map((unit) => (
                <Button
                  aria-pressed={unit.id === data.unit.id}
                  key={unit.id}
                  onClick={() => onUnitChange(unit.id)}
                  size="sm"
                  variant={unit.id === data.unit.id ? "primary" : "secondary"}
                >
                  {unit.shortName}
                </Button>
              ))}
            </div>
          ) : null}
          <span className="flex-1" />
          <PlanStatusBadge status={data.plan?.status ?? null} />
        </div>
        {data.plan ? (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold">Số tờ trình (eOffice)</span>
              <Input
                className="w-56"
                onBlur={() => void saveToTrinh()}
                onChange={(event) => setToTrinh(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void saveToTrinh();
                }}
                placeholder={`……/TTr-${data.unit.shortName}`}
                value={toTrinh}
              />
            </label>
            <Button onClick={print}>Xuất PDF</Button>
            <Button onClick={() => void copy()} variant="secondary">
              Sao chép (dán Excel)
            </Button>
          </div>
        ) : null}
        {data.plan && data.plan.status !== "approved" ? (
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Bảng chưa được Quản đốc duyệt{annex && data.plan.status !== "pending" ? "; phụ lục in dấu BẢN NHÁP" : ""}.
          </p>
        ) : null}
      </Widget>

      {annex ? (
        <div className={styles.annexScroll}>
        <iframe
          className={styles.annexFrame}
          onLoad={(event) => {
            const doc = event.currentTarget.contentDocument;
            if (doc) event.currentTarget.style.height = `${doc.documentElement.scrollHeight + 8}px`;
          }}
          ref={frameRef}
          sandbox="allow-same-origin allow-modals"
          srcDoc={annex.html}
          title={`Xem trước ${annex.fileName}`}
        />
        </div>
      ) : (
        <EmptyState description="Đơn vị chưa có bảng kế hoạch tháng này." title="Chưa có phụ lục" />
      )}
      <Toast message={toast.message} />
    </div>
  );
};
