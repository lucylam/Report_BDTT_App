"use client";

import { useMemo } from "react";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/ui";
import { buildMonthCalendarWeeks, dayKey, isWeekend, type MonthKey } from "@/lib/xuong/leave/calendar";
import { leaveRowSums } from "@/lib/xuong/leave/sums";
import type { LeaveCode } from "@/lib/xuong/leave/types";
import { CodeChip } from "./CodeChip";
import type { GridRowData } from "./LeaveGrid";

const CALENDAR_HEADERS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;

const formatNum = (value: number): string => String(value).replace(".", ",");

interface LeaveMobileCalendarProps {
  readonly month: MonthKey;
  readonly row: GridRowData;
  readonly codes: readonly LeaveCode[];
  readonly codeMap: ReadonlyMap<string, LeaveCode>;
  readonly holidays: ReadonlyMap<string, string>;
  readonly selectedDays: ReadonlySet<number>;
  readonly multiSelect: boolean;
  readonly onToggleMultiSelect: () => void;
  readonly onSelectDay: (day: number) => void;
  readonly onClearSelection: () => void;
}

/**
 * Chế độ "Lịch của tôi" 7 cột T2 -> CN trên màn hình hẹp để CBCNV xem & chạm chọn ngày nhanh.
 */
export const LeaveMobileCalendar = ({
  month,
  row,
  codes,
  codeMap,
  holidays,
  selectedDays,
  multiSelect,
  onToggleMultiSelect,
  onSelectDay,
  onClearSelection
}: LeaveMobileCalendarProps): React.ReactElement => {
  const weeks = useMemo(() => buildMonthCalendarWeeks(month), [month]);
  const sums = useMemo(() => leaveRowSums(row.cells, codes), [codes, row.cells]);
  const adjustedSet = useMemo(() => new Set(row.adjustedDays), [row.adjustedDays]);

  return (
    <div className="v10-card flex flex-col gap-3 p-3 sm:p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--v10-card-outer-ring)] pb-2.5">
        <div className="min-w-0">
          <p className="text-[0.9375rem] font-bold text-[var(--foreground)]">{row.person.fullName}</p>
          <p className="text-[0.8125rem] text-[var(--text-muted)]">
            {row.person.id} · {row.person.title}
          </p>
        </div>
        <Badge tone={row.confirmed ? "success" : "neutral"}>
          {row.confirmed ? "✓ Đã xác nhận" : "Chưa xác nhận"}
        </Badge>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[0.8125rem]">
        <span className="v10-subcard px-2 py-1 font-medium text-[var(--text-muted)]">
          HC: <b className="tabular-nums text-[var(--foreground)]">{formatNum(sums.HC)}</b>
        </span>
        {sums.P > 0 ? (
          <span className="v10-subcard px-2 py-1 font-medium text-[var(--text-muted)]">
            Phép tháng: <b className="tabular-nums text-[var(--foreground)]">{formatNum(sums.P)}</b>
          </span>
        ) : null}
        {row.balance ? (
          <>
            <span className="v10-subcard px-2 py-1 font-medium text-[var(--text-muted)]">
              Phép ĐK: <b className="tabular-nums text-[var(--foreground)]">{formatNum(row.balance.phepDk)}</b>
            </span>
            <span
              className={cn(
                "v10-subcard px-2 py-1 font-medium",
                row.balance.phepCon < 0 ? "border-rose-400/50 bg-rose-500/10 text-rose-700 dark:text-rose-200" : "text-[var(--text-muted)]"
              )}
            >
              Phép còn: <b className="tabular-nums text-[var(--foreground)]">{formatNum(row.balance.phepCon)}</b>
            </span>
          </>
        ) : null}
      </div>

      {row.canEdit ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[0.75rem] text-[var(--text-muted)]">
            {selectedDays.size > 0
              ? `Đang chọn ${selectedDays.size} ngày · bấm mã bên dưới để điền`
              : "Chạm ô ngày trên lịch để điền mã"}
          </span>
          <div className="flex items-center gap-1.5">
            {selectedDays.size > 0 ? (
              <button
                className="focus-ring rounded-full border border-[var(--v10-card-outer-ring)] px-2.5 py-1 text-[0.7188rem] font-semibold text-[var(--text-muted)] hover:text-[var(--foreground)]"
                onClick={onClearSelection}
                type="button"
              >
                Bỏ chọn
              </button>
            ) : null}
            <button
              aria-pressed={multiSelect}
              className={cn(
                "focus-ring rounded-full border px-2.5 py-1 text-[0.7188rem] font-semibold transition-colors",
                multiSelect
                  ? "border-[var(--v10-emerald)] bg-[var(--v10-emerald-soft)] text-[var(--v10-emerald-strong)]"
                  : "border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] text-[var(--text-muted)]"
              )}
              onClick={onToggleMultiSelect}
              type="button"
            >
              {multiSelect ? "✓ Đang chọn nhiều" : "Chọn nhiều ngày"}
            </button>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-7 gap-1 text-center text-[0.75rem] font-semibold uppercase tracking-[0.03em] text-[var(--text-soft)]">
        {CALENDAR_HEADERS.map((label, idx) => (
          <div className={cn("py-1", idx >= 5 && "text-[var(--v10-emerald-strong)]")} key={label}>
            {label}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {weeks.flatMap((week, wIdx) =>
          week.map((day, dIdx) => {
            if (day === null) {
              return <div aria-hidden="true" className="min-h-[58px] rounded-xl opacity-0" key={`empty-${wIdx}-${dIdx}`} />;
            }
            const iso = dayKey(month, day);
            const weekend = isWeekend(month, day);
            const holidayName = holidays.get(iso);
            const value = row.cells[day] ?? "";
            const selected = selectedDays.has(day);
            const isPending = row.pendingDays.has(day);
            const isAdjusted = adjustedSet.has(day);

            return (
              <button
                aria-label={`Ngày ${day + 1}${holidayName ? ` (${holidayName})` : ""}: ${value || "Trống"}`}
                aria-pressed={row.canEdit ? selected : undefined}
                className={cn(
                  "focus-ring relative flex min-h-[58px] flex-col items-center justify-between rounded-xl border p-1.5 transition-all",
                  holidayName
                    ? "border-amber-400/45 bg-amber-500/10"
                    : weekend
                      ? "border-[var(--v10-card-outer-ring)] bg-[var(--v10-emerald-soft)]/55"
                      : "border-[var(--v10-card-outer-ring)] bg-[var(--v10-card-solid)]/80",
                  selected && "!border-2 !border-[var(--v10-emerald)] !bg-[var(--v10-emerald-soft)] shadow-xs",
                  isAdjusted && "border-b-[3px] border-b-amber-500",
                  row.canEdit ? "cursor-pointer active:scale-[0.97]" : "cursor-default opacity-90"
                )}
                disabled={!row.canEdit}
                key={day}
                onClick={() => onSelectDay(day)}
                title={holidayName}
                type="button"
              >
                <span className="leave-cal-meta flex w-full items-center justify-between text-[0.75rem] font-semibold leading-none text-[var(--text-muted)] tabular-nums">
                  <span>{day + 1}</span>
                  {isPending ? <span aria-label="Chưa lưu" className="h-1.5 w-1.5 rounded-full bg-[var(--v10-emerald)]" /> : null}
                </span>
                <span className="flex flex-1 items-center justify-center">
                  {value ? (
                    <CodeChip code={value} codes={codeMap} />
                  ) : (
                    <span className="text-[0.6875rem] text-[var(--text-soft)]">—</span>
                  )}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
