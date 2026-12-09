"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Button, Input, Select, Textarea, Widget, WidgetHeader } from "@/components/ui";
import { formatVnDateTime, type MonthKey } from "@/lib/xuong/leave/calendar";
import { codeMap, LEAVE_SUM_FULL } from "@/lib/xuong/leave/codes";
import type { LeaveConfigResponse } from "@/lib/xuong/leave/view";
import { parseBalancePaste } from "@/lib/xuong/leave/balancePaste";
import { CodeChip } from "./CodeChip";
import { fetchJson, normalizeSearch, Toast, useToast } from "./shared";

const fmt = (value: number | null): string => (value === null ? "—" : String(value).replace(".", ","));

const DEADLINE_LABELS: Readonly<Record<string, string>> = {
  open: "Mở bảng tháng sau",
  fill: "CBCNV điền xong",
  unitHead: "Trưởng đơn vị duyệt",
  manager: "Quản đốc duyệt",
  annex: "Xuất phụ lục"
};

/** Danh mục & quỹ phép (docs/09 màn 6). */
export const LeaveConfigTab = ({ month }: { readonly month: MonthKey }): React.ReactElement => {
  const [data, setData] = useState<LeaveConfigResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [paste, setPaste] = useState("");
  const [holiday, setHoliday] = useState({ day: "", name: "" });
  const [adj, setAdj] = useState({ employeeId: "", month: month as string, kind: "comp_hours" as "leave_days" | "comp_hours", delta: "", reason: "" });
  const toast = useToast();

  const load = useCallback(async (): Promise<void> => {
    const result = await fetchJson<LeaveConfigResponse>(`/api/xuong/nghi-phep/danh-muc?thang=${month}`);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setData(result.data);
  }, [month]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const parsed = useMemo(() => (data && paste.trim() ? parseBalancePaste(paste, data.year) : null), [data, paste]);

  const balances = useMemo(() => {
    if (!data) return [];
    const q = normalizeSearch(search.trim());
    return q ? data.balances.filter((row) => normalizeSearch(`${row.fullName} ${row.employeeId} ${row.unitName}`).includes(q)) : data.balances;
  }, [data, search]);

  const codesMap = useMemo(() => codeMap(data?.codes ?? []), [data]);

  if (error) return <Alert tone="warning">{error}</Alert>;
  if (!data) return <p className="text-sm font-semibold text-[var(--text-muted)]">Đang tải…</p>;

  const saveBalances = async (): Promise<void> => {
    if (!parsed?.rows.length) return;
    for (let i = 0; i < parsed.rows.length; i += 100) {
      const result = await fetchJson("/api/xuong/nghi-phep/quy-phep", {
        method: "PUT",
        body: JSON.stringify({ rows: parsed.rows.slice(i, i + 100) })
      });
      if (!result.ok) {
        toast.show(result.error);
        return;
      }
    }
    toast.show(`Đã lưu quỹ phép ${parsed.rows.length} người`);
    setPaste("");
    await load();
  };

  const copyTemplate = async (): Promise<void> => {
    const header = ["Mã NV", "Họ tên", "Phép được nghỉ", "Tháng bắt đầu", "Tồn phép đầu", "Tồn giờ NB đầu", "Ghi chú"];
    const lines = data.balances.map((row) =>
      [
        row.employeeId,
        row.fullName,
        fmt(row.phepDuocNghi).replace("—", ""),
        row.startMonth ?? `${data.year}-01`,
        fmt(row.tonPhepDau).replace("—", ""),
        fmt(row.tonGioNbDau).replace("—", ""),
        row.note ?? ""
      ].join("\t")
    );
    try {
      await navigator.clipboard.writeText([header.join("\t"), ...lines].join("\n"));
      toast.show("Đã chép mẫu. Dán vào Excel, sửa, rồi chép lại và dán vào ô dưới.");
    } catch {
      toast.show("Trình duyệt chặn sao chép");
    }
  };

  const addHoliday = async (): Promise<void> => {
    const result = await fetchJson("/api/xuong/nghi-phep/ngay-le", { method: "POST", body: JSON.stringify(holiday) });
    if (!result.ok) {
      toast.show(result.error);
      return;
    }
    setHoliday({ day: "", name: "" });
    toast.show("Đã thêm ngày lễ");
    await load();
  };

  const removeHoliday = async (day: string): Promise<void> => {
    const result = await fetchJson(`/api/xuong/nghi-phep/ngay-le?ngay=${day}`, { method: "DELETE" });
    if (!result.ok) {
      toast.show(result.error);
      return;
    }
    toast.show("Đã xóa ngày lễ");
    await load();
  };

  const addAdjustment = async (): Promise<void> => {
    const result = await fetchJson("/api/xuong/nghi-phep/quy-phep/dieu-chinh", {
      method: "POST",
      body: JSON.stringify(adj)
    });
    if (!result.ok) {
      toast.show(result.error);
      return;
    }
    setAdj((value) => ({ ...value, delta: "", reason: "" }));
    toast.show("Đã ghi điều chỉnh");
    await load();
  };

  // Bảng quỹ phép nhập theo kiểu "dán Excel": mã NV ở cột đầu; dòng tiêu đề tự bỏ.
  const pasteRowsForSave = parsed?.rows ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Widget>
        <WidgetHeader
          subtitle={`Năm ${data.year}. Phép còn lại tính đến hết tháng trước tháng ${month.slice(5)}/${month.slice(0, 4)}; code tự tính, không nhập tay.`}
          title="Quỹ phép & giờ nghỉ bù"
          tone="primary"
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Input
            aria-label="Tìm người"
            className="max-w-xs"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm tên, mã, đơn vị"
            value={search}
          />
          {data.canEditBalances ? (
            <Button onClick={() => void copyTemplate()} variant="secondary">
              Chép mẫu ra Excel
            </Button>
          ) : null}
        </div>
        <div className="mt-3 max-h-[28rem] overflow-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead className="sticky top-0 bg-[var(--surface)]">
              <tr className="border-b border-[var(--line)] text-left text-[var(--text-muted)]">
                <th className="px-2 py-2 font-semibold">Người</th>
                <th className="px-2 py-2 font-semibold">Đơn vị</th>
                <th className="px-2 py-2 text-right font-semibold">Phép được nghỉ</th>
                <th className="px-2 py-2 font-semibold">Tháng bắt đầu</th>
                <th className="px-2 py-2 text-right font-semibold">Tồn phép đầu</th>
                <th className="px-2 py-2 text-right font-semibold">Tồn giờ NB đầu</th>
                <th className="px-2 py-2 text-right font-semibold">Phép còn</th>
                <th className="px-2 py-2 text-right font-semibold">Giờ NB còn</th>
              </tr>
            </thead>
            <tbody>
              {balances.map((row) => (
                <tr className="border-b border-[var(--line)]" key={row.employeeId}>
                  <td className="px-2 py-1.5">
                    <b>{row.fullName}</b> <span className="text-xs text-[var(--text-muted)]">{row.employeeId}</span>
                  </td>
                  <td className="px-2 py-1.5">{row.unitName}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{fmt(row.phepDuocNghi)}</td>
                  <td className="px-2 py-1.5 tabular-nums">{row.startMonth ?? "—"}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{fmt(row.tonPhepDau)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{fmt(row.tonGioNbDau)}</td>
                  <td className="px-2 py-1.5 text-right font-bold tabular-nums">{fmt(row.phepConTruoc)}</td>
                  <td className="px-2 py-1.5 text-right font-bold tabular-nums">{fmt(row.gioNbConTruoc)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {data.canEditBalances ? (
          <div className="mt-4 flex flex-col gap-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">
                Dán từ Excel: Mã NV · Phép được nghỉ · Tháng bắt đầu · Tồn phép đầu · Tồn giờ NB đầu · Ghi chú
              </span>
              <Textarea
                className="min-h-28 font-mono text-sm"
                onChange={(event) => setPaste(event.target.value)}
                placeholder={"000331\t15\t2027-01\t15\t16\n000469\t14,5\t2027-01\t3\t0"}
                value={paste}
              />
            </label>
            {parsed ? (
              <p className="text-sm">
                Đọc được <b>{pasteRowsForSave.length}</b> dòng
                {parsed.errors.length ? (
                  <span className="text-[var(--danger-strong)]"> · {parsed.errors.length} dòng lỗi: {parsed.errors.slice(0, 3).join("; ")}</span>
                ) : null}
              </p>
            ) : null}
            <div>
              <Button disabled={!pasteRowsForSave.length} onClick={() => void saveBalances()}>
                Lưu quỹ phép
              </Button>
            </div>
          </div>
        ) : null}
      </Widget>

      <Widget>
        <WidgetHeader subtitle="Giờ nghỉ bù phát sinh, điều chỉnh phép; luôn ghi lý do" title="Điều chỉnh quỹ" tone="warning" />
        {data.canEditBalances ? (
          <form
            className="mt-3 grid gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_3fr_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              void addAdjustment();
            }}
          >
            <Select aria-label="Người" onChange={(event) => setAdj({ ...adj, employeeId: event.target.value })} value={adj.employeeId}>
              <option value="">Chọn người…</option>
              {data.balances.map((row) => (
                <option key={row.employeeId} value={row.employeeId}>
                  {row.fullName} · {row.employeeId}
                </option>
              ))}
            </Select>
            <Input aria-label="Tháng" onChange={(event) => setAdj({ ...adj, month: event.target.value })} type="month" value={adj.month} />
            <Select aria-label="Loại" onChange={(event) => setAdj({ ...adj, kind: event.target.value as "leave_days" | "comp_hours" })} value={adj.kind}>
              <option value="comp_hours">Giờ nghỉ bù</option>
              <option value="leave_days">Ngày phép</option>
            </Select>
            <Input aria-label="Số cộng/trừ" inputMode="decimal" onChange={(event) => setAdj({ ...adj, delta: event.target.value })} placeholder="+8 hoặc -1" value={adj.delta} />
            <Input aria-label="Lý do" onChange={(event) => setAdj({ ...adj, reason: event.target.value })} placeholder="Lý do" value={adj.reason} />
            <Button disabled={!adj.employeeId || !adj.delta.trim() || !adj.reason.trim()} type="submit">
              Ghi
            </Button>
          </form>
        ) : null}
        <ul className="mt-3 flex flex-col gap-1 text-sm">
          {data.adjustments.length ? (
            data.adjustments.map((item) => (
              <li className="border-b border-[var(--line)] py-1.5" key={item.id}>
                <b>{item.employeeName}</b> · tháng {item.month} ·{" "}
                <b className="tabular-nums">
                  {item.delta > 0 ? "+" : ""}
                  {fmt(item.delta)} {item.kind === "leave_days" ? "ngày phép" : "giờ NB"}
                </b>{" "}
                · {item.reason}
                <span className="text-xs text-[var(--text-muted)]">
                  {" "}
                  · {item.createdByName ?? ""} {formatVnDateTime(item.createdAt)}
                </span>
              </li>
            ))
          ) : (
            <li className="text-[var(--text-muted)]">Chưa có điều chỉnh năm {data.year}.</li>
          )}
        </ul>
      </Widget>

      <div className="grid gap-4 lg:grid-cols-2">
        <Widget>
          <WidgetHeader subtitle="Gõ mã không dấu được (D → Đ). Mã ghép: P N.472, N.XYZ…" title="Ký hiệu chấm công" tone="neutral" />
          <table className="mt-3 w-full border-collapse text-sm">
            <tbody>
              {data.codes
                .filter((code) => code.active)
                .map((code) => (
                  <tr className="border-b border-[var(--line)]" key={code.code}>
                    <td className="w-16 px-2 py-1.5">
                      <CodeChip code={code.code} codes={codesMap} />
                    </td>
                    <td className="px-2 py-1.5">{code.name}</td>
                    <td className="px-2 py-1.5 text-xs text-[var(--text-muted)]">
                      gõ <kbd>{code.typingKey}</kbd>
                      {code.sumCol ? ` · cột ${LEAVE_SUM_FULL[code.sumCol]}` : ""}
                      {code.quota === "day" ? " · trừ phép" : code.quota === "hour" ? ` · trừ ${code.quotaAmount} giờ NB` : ""}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Widget>

        <div className="flex flex-col gap-4">
          <Widget>
            <WidgetHeader subtitle={`Năm ${data.year} · ô lễ điền sẵn H`} title="Ngày lễ" tone="neutral" />
            <ul className="mt-3 flex flex-col gap-1 text-sm">
              {data.holidays.map((item) => (
                <li className="flex items-center justify-between gap-2 border-b border-[var(--line)] py-1" key={item.day}>
                  <span>
                    <b className="tabular-nums">{item.day.split("-").reverse().join("/")}</b> · {item.name}
                  </span>
                  {data.canEditHolidays ? (
                    <Button aria-label={`Xóa ngày lễ ${item.day}`} onClick={() => void removeHoliday(item.day)} size="sm" variant="ghost">
                      Xóa
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
            {data.canEditHolidays ? (
              <form
                className="mt-3 flex flex-wrap gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void addHoliday();
                }}
              >
                <Input aria-label="Ngày lễ" className="w-44" onChange={(event) => setHoliday({ ...holiday, day: event.target.value })} type="date" value={holiday.day} />
                <Input aria-label="Tên ngày lễ" className="flex-1" onChange={(event) => setHoliday({ ...holiday, name: event.target.value })} placeholder="Tên ngày lễ" value={holiday.name} />
                <Button disabled={!holiday.day || !holiday.name.trim()} type="submit">
                  Thêm
                </Button>
              </form>
            ) : null}
          </Widget>

          <Widget>
            <WidgetHeader subtitle="Ngày trong tháng (tạm, sửa ở cấu hình)" title="Hạn các bước" tone="neutral" />
            <ul className="mt-3 flex flex-col gap-1 text-sm">
              {Object.entries(data.deadlines ?? {}).map(([key, day]) => (
                <li key={key}>
                  {DEADLINE_LABELS[key] ?? key}: <b>ngày {day}</b>
                </li>
              ))}
            </ul>
            {data.shiftPattern ? (
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                Lịch ca: {data.shiftPattern.cycle.map((item) => item || "–").join(" ")} · mốc {data.shiftPattern.anchor}
              </p>
            ) : null}
          </Widget>
        </div>
      </div>
      <Toast message={toast.message} />
    </div>
  );
};
