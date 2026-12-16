"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Alert, Badge, Button, Dialog, EmptyState, Input, SectionSkeleton, Select, Textarea, Widget, WidgetHeader } from "@/components/ui";
import { V10PillTabs, V10WorkflowStepper, type V10WorkflowStep, type V10WorkflowStepState } from "@/components/v10/V10Visuals";
import { formatVnDateTime, monthLabel, type MonthKey } from "@/lib/xuong/leave/calendar";
import { leaveRowIssues } from "@/lib/xuong/leave/checks";
import { activeCodes, groupLeaveCodes, LEAVE_SUM_COLUMNS, parseLeaveInput } from "@/lib/xuong/leave/codes";
import { leaveBalanceFromBase, leaveRowSums } from "@/lib/xuong/leave/sums";
import type { LeaveIssue, LeaveSumColumn } from "@/lib/xuong/leave/types";
import type { LeaveChangeRequestView, LeavePlanResponse, LeaveRowSaved, LeaveUnitRef } from "@/lib/xuong/leave/view";
import { unitHeadTitle } from "@/lib/xuong/permissions";
import { needsLeaveConfirm, NVX_UNIT } from "@/lib/xuong/leave/workflow";
import { CodeChip } from "./CodeChip";
import { LeaveGrid, type CellChange, type GridRowData, type LeaveGridHandle, type Selection } from "./LeaveGrid";
import { LeaveMobileCalendar } from "./LeaveMobileCalendar";
import { fetchJson, PlanStatusBadge, PromptDialog, type PromptRequest, Toast, useToast } from "./shared";
import styles from "./leave.module.css";

interface LocalRow {
  readonly cells: readonly string[];
  readonly note: string;
  readonly confirmedAt: string | null;
}

interface PendingRow {
  days: Map<number, string>;
  note?: string;
}

interface UndoEntry {
  readonly done: readonly { employeeId: string; day: number; old: string; value: string }[];
}

const SAVE_DELAY_MS = 700;
const ALWAYS_SUMS: readonly LeaveSumColumn[] = ["HC", "P", "TOT"];
const QUICK_PICK_CODES = ["NM", "P", "CT", "NB", "N", "Đ", "VP", "HT", "O", "H"] as const;

const formatTimer = (ms: number): string => {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/** Đồng hồ bấm giờ tự đếm mỗi giây; tách riêng để không render lại cả bảng kế hoạch. */
const FillTimer = ({ start, end }: { readonly start: number; readonly end: number | null }): React.ReactElement => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (end) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [end]);
  return (
    <span className={styles.timer}>
      {end ? `Bạn điền xong trong ${formatTimer(end - start)}` : `Bấm giờ ${formatTimer(now - start)}`}
    </span>
  );
};

const EMPTY_DAYS: ReadonlySet<number> = new Set();

export const LeavePlanTab = ({
  month,
  unitId,
  onUnitChange,
  onOpenAnnex
}: {
  readonly month: MonthKey;
  readonly unitId: string | null;
  readonly onUnitChange: (unitId: string | null) => void;
  readonly onOpenAnnex: (unitId: string) => void;
}): React.ReactElement => {
  const [data, setData] = useState<LeavePlanResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [local, setLocal] = useState<Map<string, LocalRow>>(new Map());
  const [pendingDays, setPendingDays] = useState<ReadonlyMap<string, ReadonlySet<number>>>(new Map());
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [prompt, setPrompt] = useState<PromptRequest | null>(null);
  const [timer, setTimer] = useState<{ start: number; end: number | null } | null>(null);
  const [changeDialog, setChangeDialog] = useState<{ days: number[] } | null>(null);
  const [mobileView, setMobileView] = useState<"my" | "unit">("my");
  const [selectedCalendarDays, setSelectedCalendarDays] = useState<ReadonlySet<number>>(new Set());
  const [calendarMultiSelect, setCalendarMultiSelect] = useState(false);
  const [gridSelection, setGridSelection] = useState<Selection | null>(null);
  const [showAllCodesSheet, setShowAllCodesSheet] = useState(false);
  const toast = useToast();
  const gridRef = useRef<LeaveGridHandle>(null);
  const pending = useRef<Map<string, PendingRow>>(new Map());
  const inflight = useRef<Map<string, PendingRow>>(new Map());
  const saveTimer = useRef<number | null>(null);
  const undo = useRef<UndoEntry[]>([]);
  const redo = useRef<UndoEntry[]>([]);
  const dataRef = useRef<LeavePlanResponse | null>(null);
  const localRef = useRef(local);
  useEffect(() => {
    localRef.current = local;
  }, [local]);

  /** Chép danh sách ô chờ lưu (pending + đang gửi) ra state để vẽ chấm "chưa lưu". */
  const syncPending = useCallback((): void => {
    const next = new Map<string, Set<number>>();
    for (const source of [pending.current, inflight.current]) {
      for (const [employeeId, item] of source) {
        const days = next.get(employeeId) ?? new Set<number>();
        for (const day of item.days.keys()) days.add(day);
        next.set(employeeId, days);
      }
    }
    setPendingDays(next);
  }, []);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    const query = new URLSearchParams({ thang: month });
    if (unitId) query.set("donVi", unitId);
    const result = await fetchJson<LeavePlanResponse>(`/api/xuong/nghi-phep/bang?${query.toString()}`);
    if (!result.ok && result.status === 403 && unitId) {
      onUnitChange(null);
      return;
    }
    setLoading(false);
    if (!result.ok) {
      setError(result.error);
      setData(null);
      return;
    }
    setError(null);
    dataRef.current = result.data;
    setData(result.data);
    setLocal(
      new Map(result.data.rows.map((row) => [row.person.id, { cells: row.cells, note: row.note, confirmedAt: row.confirmedAt }]))
    );
    pending.current = new Map();
    inflight.current = new Map();
    undo.current = [];
    redo.current = [];
    setSelectedCalendarDays(new Set());
    setGridSelection(null);
    const meRowLoaded = result.data.rows.find((row) => row.person.id === result.data.me.employeeId);
    setMobileView(meRowLoaded?.canEdit ? "my" : "unit");
    syncPending();
  }, [month, onUnitChange, syncPending, unitId]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  // Cảnh báo khi rời trang còn ô chưa lưu.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent): void => {
      if (pending.current.size || inflight.current.size) event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  const flush = useCallback(async (): Promise<boolean> => {
    if (saveTimer.current) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    const plan = dataRef.current?.plan;
    if (!plan || !pending.current.size) return true;
    const batch = pending.current;
    pending.current = new Map();
    inflight.current = batch;
    syncPending();
    setSaveState("saving");
    const changes: CellChange[] = [];
    const notes: { employeeId: string; note: string }[] = [];
    for (const [employeeId, item] of batch) {
      for (const [day, value] of item.days) changes.push({ employeeId, day, value });
      if (item.note !== undefined) notes.push({ employeeId, note: item.note });
    }
    const result = await fetchJson<{ saved: LeaveRowSaved[]; skipped: number }>("/api/xuong/nghi-phep/bang", {
      method: "PATCH",
      body: JSON.stringify({ planId: plan.id, changes, notes })
    });
    inflight.current = new Map();
    if (!result.ok) {
      // Giữ lại để lưu lần sau (không ghi đè thay đổi mới hơn).
      for (const [employeeId, item] of batch) {
        const current = pending.current.get(employeeId) ?? { days: new Map<number, string>() };
        for (const [day, value] of item.days) if (!current.days.has(day)) current.days.set(day, value);
        if (current.note === undefined && item.note !== undefined) current.note = item.note;
        pending.current.set(employeeId, current);
      }
      syncPending();
      setSaveState("error");
      toast.show(`Chưa lưu được: ${result.error}`);
      return false;
    }
    setLocal((prev) => {
      const next = new Map(prev);
      for (const saved of result.data.saved) {
        const row = next.get(saved.employeeId);
        if (row) next.set(saved.employeeId, { ...row, confirmedAt: saved.confirmedAt });
      }
      return next;
    });
    if (result.data.skipped) toast.show(`Bỏ qua ${result.data.skipped} ô không có quyền sửa`);
    syncPending();
    setSaveState(pending.current.size ? "saving" : "saved");
    return true;
  }, [syncPending, toast]);

  const scheduleSave = useCallback(() => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void flush();
    }, SAVE_DELAY_MS);
  }, [flush]);

  const editable = useMemo(() => new Map((data?.rows ?? []).map((row) => [row.person.id, row.canEdit])), [data]);

  const applyChanges = useCallback(
    (changes: readonly CellChange[], label?: string, fromHistory = false): void => {
      const current = localRef.current;
      let skipped = 0;
      const done: { employeeId: string; day: number; old: string; value: string }[] = [];
      const next = new Map(current);
      for (const change of changes) {
        if (!editable.get(change.employeeId)) {
          skipped += 1;
          continue;
        }
        const row = next.get(change.employeeId);
        if (!row || change.day < 0 || change.day >= row.cells.length) continue;
        const old = row.cells[change.day] ?? "";
        if (old === change.value) continue;
        const cells = [...row.cells];
        cells[change.day] = change.value;
        const meId = dataRef.current?.me.employeeId;
        next.set(change.employeeId, {
          ...row,
          cells,
          confirmedAt: change.employeeId === meId ? null : row.confirmedAt
        });
        done.push({ employeeId: change.employeeId, day: change.day, old, value: change.value });
        const item = pending.current.get(change.employeeId) ?? { days: new Map<number, string>() };
        item.days.set(change.day, change.value);
        pending.current.set(change.employeeId, item);
      }
      if (done.length) {
        localRef.current = next;
        setLocal(next);
        if (!fromHistory) {
          undo.current.push({ done });
          if (undo.current.length > 200) undo.current.shift();
          redo.current = [];
        }
        const meId = dataRef.current?.me.employeeId;
        if (done.some((item) => item.employeeId === meId)) setTimer((value) => value ?? { start: Date.now(), end: null });
        syncPending();
        setSaveState("saving");
        scheduleSave();
      }
      if (skipped) toast.show(`Bỏ qua ${skipped} ô không có quyền sửa`);
      else if (label && done.length > 1) toast.show(label);
    },
    [editable, scheduleSave, syncPending, toast]
  );

  const onNote = useCallback(
    (employeeId: string, note: string): void => {
      if (!editable.get(employeeId)) return;
      setLocal((prev) => {
        const row = prev.get(employeeId);
        if (!row) return prev;
        const next = new Map(prev);
        next.set(employeeId, { ...row, note });
        localRef.current = next;
        return next;
      });
      const item = pending.current.get(employeeId) ?? { days: new Map<number, string>() };
      item.note = note;
      pending.current.set(employeeId, item);
      setSaveState("saving");
      scheduleSave();
    },
    [editable, scheduleSave]
  );

  const onUndo = useCallback(() => {
    const entry = undo.current.pop();
    if (!entry) return;
    applyChanges(entry.done.map((item) => ({ employeeId: item.employeeId, day: item.day, value: item.old })), undefined, true);
    redo.current.push(entry);
    toast.show("Đã hoàn tác");
  }, [applyChanges, toast]);

  const onRedo = useCallback(() => {
    const entry = redo.current.pop();
    if (!entry) return;
    applyChanges(entry.done.map((item) => ({ employeeId: item.employeeId, day: item.day, value: item.value })), undefined, true);
    undo.current.push(entry);
  }, [applyChanges]);

  const codes = useMemo(() => data?.codes ?? [], [data]);
  const codeLookup = useMemo(() => new Map(codes.map((item) => [item.code, item] as const)), [codes]);
  const holidays = useMemo(() => new Map((data?.holidays ?? []).map((item) => [item.day, item.name])), [data]);
  const holidaySet = useMemo(() => new Set(holidays.keys()), [holidays]);

  const rowState = useMemo(() => {
    if (!data) return { gridRows: [] as GridRowData[], issues: [] as LeaveIssue[] };
    const issues: LeaveIssue[] = [];
    const gridRows = data.rows.map((row) => {
      const current = local.get(row.person.id) ?? { cells: row.cells, note: row.note, confirmedAt: row.confirmedAt };
      const rowIssues = leaveRowIssues({
        person: row.person,
        month: data.month,
        cells: current.cells,
        note: current.note,
        balanceBase: row.balanceBase,
        holidays: holidaySet,
        codes
      });
      issues.push(...rowIssues);
      return {
        person: row.person,
        cells: current.cells,
        defaults: row.defaults,
        note: current.note,
        canEdit: row.canEdit,
        confirmed: Boolean(current.confirmedAt),
        adjustedDays: row.adjustedDays,
        pendingDays: pendingDays.get(row.person.id) ?? EMPTY_DAYS,
        balance: row.balanceBase ? leaveBalanceFromBase(row.balanceBase, current.cells, codes) : null,
        noteMissing: rowIssues.some((issue) => issue.day === "note")
      };
    });
    return { gridRows, issues };
  }, [codes, data, holidaySet, local, pendingDays]);

  const gridRows = rowState.gridRows;

  const sumColumns = useMemo<readonly LeaveSumColumn[]>(() => {
    const used = new Set<LeaveSumColumn>(ALWAYS_SUMS);
    for (const row of gridRows) {
      const sums = leaveRowSums(row.cells, codes);
      for (const key of LEAVE_SUM_COLUMNS) if (sums[key]) used.add(key);
    }
    return LEAVE_SUM_COLUMNS.filter((key) => used.has(key));
  }, [codes, gridRows]);

  const runAction = useCallback(
    async (action: string, extra: Record<string, unknown> = {}, success?: string): Promise<void> => {
      const plan = dataRef.current?.plan;
      if (!plan) return;
      if (!(await flush())) return;
      const result = await fetchJson<{ status: string }>("/api/xuong/nghi-phep/bang/hanh-dong", {
        method: "POST",
        body: JSON.stringify({ planId: plan.id, action, ...extra })
      });
      if (!result.ok) {
        toast.show(result.error);
        return;
      }
      if (success) toast.show(success);
      if (action === "confirm") setTimer((value) => (value && !value.end ? { ...value, end: Date.now() } : value));
      await load();
    },
    [flush, load, toast]
  );

  const quickPickCodes = useMemo(() => {
    const picked = QUICK_PICK_CODES.flatMap((code) => {
      const found = codeLookup.get(code);
      return found ? [found] : [];
    });
    return picked.length > 0 ? picked : codes.slice(0, 8);
  }, [codeLookup, codes]);

  const canEditSelectedGrid = useMemo(() => {
    if (!gridSelection) return false;
    return gridRows.slice(gridSelection.r0, gridSelection.r1 + 1).some((row) => row.canEdit);
  }, [gridRows, gridSelection]);

  const myGridRow = data ? gridRows.find((row) => row.person.id === data.me.employeeId) ?? null : null;
  const activeMobileView: "my" | "unit" = myGridRow ? mobileView : "unit";
  const mobilePickerMode: "calendar" | "grid" | null = data?.plan
    ? activeMobileView === "my" && myGridRow?.canEdit && selectedCalendarDays.size > 0
      ? "calendar"
      : activeMobileView === "unit" && canEditSelectedGrid
        ? "grid"
        : null
    : null;

  const mobilePickerTitle = useMemo(() => {
    if (!data) return "";
    if (mobilePickerMode === "calendar") {
      const sorted = [...selectedCalendarDays].sort((a, b) => a - b);
      if (sorted.length === 1) return `Ngày ${sorted[0] + 1}/${data.month.slice(5)}`;
      return `${sorted.length} ngày đang chọn`;
    }
    if (mobilePickerMode === "grid" && gridSelection) {
      const count = (gridSelection.r1 - gridSelection.r0 + 1) * (gridSelection.c1 - gridSelection.c0 + 1);
      if (count === 1) {
        const target = gridRows[gridSelection.r0];
        const shortName = target?.person.fullName.split(/\s+/).slice(-2).join(" ") ?? "";
        return `Ngày ${gridSelection.c0 + 1}/${data.month.slice(5)} · ${shortName}`;
      }
      return `${count} ô đang chọn`;
    }
    return "";
  }, [data, gridRows, gridSelection, mobilePickerMode, selectedCalendarDays]);

  if (loading && !data) {
    return <SectionSkeleton label={`Đang tải bảng tháng ${monthLabel(month)}…`} rows={6} variant="table" />;
  }
  if (error) return <Alert tone="warning">{error}</Alert>;
  if (!data) return <></>;

  const { plan, permissions, me } = data;
  const myRow = data.rows.find((row) => row.person.id === me.employeeId) ?? null;
  const myLocal = myRow ? local.get(myRow.person.id) : undefined;
  const status = plan?.status ?? null;
  const open = status === "draft" || status === "returned";
  const errors = rowState.issues.filter((issue) => issue.level === "error");
  // Dòng Quản đốc không cần xác nhận đã điền: không tính vào số đã xác nhận.
  const confirmRows = gridRows.filter((row) => needsLeaveConfirm(row.person));
  const confirmedCount = confirmRows.filter((row) => row.confirmed).length;
  const confirmTotal = confirmRows.length;
  const myNeedsConfirm = myRow ? needsLeaveConfirm(myRow.person) : false;
  const myIssues = rowState.issues.filter((issue) => issue.employeeId === me.employeeId);
  const unitName = data.unit.name;
  const headTitle = unitHeadTitle(data.unit.id);
  const qdCanApprove = permissions.approveL2 && (status === "pending" || (data.unit.id === NVX_UNIT && open));
  const myConfirmed = Boolean(myLocal?.confirmedAt);
  const allConfirmed = confirmTotal > 0 && confirmedCount === confirmTotal;
  const workflowSteps: readonly V10WorkflowStep[] = plan
    ? [
        {
          key: "fill",
          label: "Điền dòng",
          state: status === "pending" || status === "approved" || myConfirmed || confirmedCount > 0 || timer !== null || saveState === "saved" ? "done" : "current"
        },
        {
          key: "confirm",
          label: "Xác nhận",
          meta: myConfirmed && !allConfirmed && status === "draft" ? `Bạn ✓ · ${confirmedCount}/${confirmTotal}` : `${confirmedCount}/${confirmTotal}`,
          state: status === "pending" || status === "approved" || allConfirmed || myConfirmed ? "done" : status === "returned" ? "upcoming" : timer !== null || saveState === "saved" ? "current" : "upcoming"
        },
        ...(data.unit.id !== NVX_UNIT
          ? [
              {
                key: "approveL1",
                label: `${headTitle} duyệt`,
                meta: status === "returned" ? "Trả lại" : undefined,
                state: (status === "pending" || status === "approved"
                  ? "done"
                  : status === "returned"
                    ? "danger"
                    : myConfirmed || confirmedCount > 0
                      ? "current"
                      : "upcoming") as V10WorkflowStepState
              }
            ]
          : []),
        {
          key: "approveL2",
          label: "Quản đốc duyệt",
          meta: status === "returned" && data.unit.id === NVX_UNIT ? "Trả lại" : undefined,
          state:
            status === "approved"
              ? "done"
              : status === "returned" && data.unit.id === NVX_UNIT
                ? "danger"
                : status === "pending" || (data.unit.id === NVX_UNIT && status === "draft" && (myConfirmed || confirmedCount > 0))
                  ? "current"
                  : "upcoming"
        },
        {
          key: "lock",
          label: "Bảng khóa",
          state: status === "approved" ? "done" : "upcoming"
        }
      ]
    : [];

  const confirm = (): void => {
    const err = myIssues.find((issue) => issue.level === "error");
    if (err) {
      toast.show(err.message);
      return;
    }
    if (myIssues.some((issue) => issue.day === "note")) {
      toast.show("Nhập lý do, nơi nghỉ trước khi xác nhận");
      return;
    }
    void runAction("confirm", {}, `Đã xác nhận. ${headTitle} sẽ thấy bạn đã điền xong.`);
  };

  const approveL1 = (): void => {
    if (errors.length) {
      toast.show(`Còn ${errors.length} lỗi: ${errors[0].message}`);
      return;
    }
    const left = confirmTotal - confirmedCount;
    setPrompt({
      title: "Duyệt và gửi Quản đốc?",
      description: `${left ? `Còn ${left} người chưa xác nhận. ` : ""}Sau khi QĐ duyệt, bảng sẽ khóa.`,
      confirmLabel: "Duyệt & gửi Quản đốc",
      needText: false,
      onConfirm: () => void runAction("approveL1", {}, "Đã gửi Quản đốc")
    });
  };

  const approveL2 = (): void => {
    if (errors.length) {
      toast.show(`Còn lỗi: ${errors[0].message}`);
      return;
    }
    setPrompt({
      title: "Quản đốc duyệt kế hoạch?",
      description: `${unitName} · tháng ${monthLabel(data.month)}. Bảng sẽ khóa; muốn đổi phải qua đề nghị đổi hoặc mở lại.`,
      confirmLabel: "Duyệt",
      needText: false,
      optionalText: true,
      placeholder: data.unit.id === NVX_UNIT ? "Nhận xét (không bắt buộc)" : `Nhận xét gửi ${headTitle} (không bắt buộc)`,
      onConfirm: (note) => void runAction("approveL2", note ? { reason: note } : {}, "Đã duyệt. Phụ lục sẵn sàng xuất.")
    });
  };

  const returnPlan = (): void =>
    setPrompt({
      title: "Trả lại kế hoạch",
      description: `${headTitle} sẽ nhận thông báo kèm nhận xét này và sửa lại.`,
      confirmLabel: "Trả lại",
      needText: true,
      danger: true,
      placeholder: "Nhận xét, lý do trả lại",
      onConfirm: (reason) => void runAction("return", { reason }, "Đã trả lại")
    });

  const reopen = (): void =>
    setPrompt({
      title: "Mở lại bảng đã duyệt",
      description: "Bảng về trạng thái đang nhập, phải duyệt lại 2 cấp. Ghi lý do vào nhật ký.",
      confirmLabel: "Mở lại",
      needText: true,
      danger: true,
      placeholder: "Lý do mở lại",
      onConfirm: (reason) => void runAction("reopen", { reason }, "Đã mở lại bảng")
    });

  const openChangeRequest = (): void => {
    const sel = gridRef.current?.getSelection();
    const myIndex = gridRows.findIndex((row) => row.person.id === me.employeeId);
    if (sel && sel.r0 === myIndex && sel.r1 === myIndex) {
      const days: number[] = [];
      for (let c = sel.c0; c <= sel.c1; c += 1) days.push(c + 1);
      setChangeDialog({ days });
      return;
    }
    if (selectedCalendarDays.size > 0) {
      setChangeDialog({ days: [...selectedCalendarDays].sort((a, b) => a - b).map((d) => d + 1) });
      return;
    }
    toast.show("Chọn các ngày trên dòng của bạn rồi bấm Đề nghị đổi");
    gridRef.current?.focusCell(me.employeeId, sel?.fc ?? 0);
  };

  const units: readonly LeaveUnitRef[] = data.units;

  const applyMobilePickedCode = (code: string): void => {
    if (mobilePickerMode === "calendar" && myGridRow) {
      const days = [...selectedCalendarDays].sort((a, b) => a - b);
      applyChanges(
        days.map((day) => ({ employeeId: myGridRow.person.id, day, value: code })),
        days.length > 1 ? `Đã điền ${code || "trống"} cho ${days.length} ngày` : undefined
      );
      setShowAllCodesSheet(false);
      if (calendarMultiSelect) setSelectedCalendarDays(new Set());
      return;
    }
    if (mobilePickerMode === "grid") {
      gridRef.current?.applyCode(code);
      setShowAllCodesSheet(false);
    }
  };

  const clearMobileSelection = (): void => {
    setShowAllCodesSheet(false);
    if (mobilePickerMode === "calendar") {
      setSelectedCalendarDays(new Set());
    } else if (mobilePickerMode === "grid") {
      gridRef.current?.clearSelection();
    }
  };

  const onSelectCalendarDay = (day: number): void => {
    if (!myGridRow?.canEdit) return;
    setSelectedCalendarDays((prev) => {
      if (calendarMultiSelect) {
        const next = new Set(prev);
        if (next.has(day)) next.delete(day);
        else next.add(day);
        return next;
      }
      if (prev.size === 1 && prev.has(day)) return new Set();
      return new Set([day]);
    });
  };

  const hasNoteInput = Boolean(myRow && myRow.canEdit && myLocal);
  const hasActionButtons = Boolean(
    (myRow && open && myRow.canEdit) ||
      (permissions.approveL1 && open) ||
      qdCanApprove ||
      (permissions.returnPlan && qdCanApprove) ||
      (permissions.reopen && status === "approved") ||
      myRow?.canRequestChange ||
      permissions.exportAnnex
  );

  return (
    <div className={`flex flex-col gap-3.5 sm:gap-4 ${mobilePickerMode ? "pb-32 md:pb-0" : ""}`}>
      <div className="v10-toolbar justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {units.length > 1 ? (
            <>
              <div className="hidden md:block">
                <V10PillTabs
                  activeKey={data.unit.id}
                  ariaLabel="Chọn đơn vị"
                  items={units.map((unit) => ({ key: unit.id, label: unit.name.replace("Đội TB ", "") }))}
                  onChange={onUnitChange}
                  size="sm"
                />
              </div>
              <div className="flex min-w-0 flex-1 items-center gap-2 md:hidden">
                <Select
                  aria-label="Chọn đơn vị"
                  className="!min-h-9 flex-1 text-[0.8125rem] font-semibold"
                  onChange={(e) => onUnitChange(e.target.value)}
                  value={data.unit.id}
                >
                  {units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name}
                    </option>
                  ))}
                </Select>
              </div>
            </>
          ) : (
            <b className="text-[0.8438rem] font-semibold">{unitName}</b>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PlanStatusBadge status={status} />
          {plan ? (
            <span className="text-[0.7812rem] text-[var(--text-muted)]">
              Đã xác nhận <b className="tabular-nums text-[var(--foreground)]">{confirmedCount}/{confirmTotal}</b>
            </span>
          ) : null}
          <span aria-live="polite" className="text-[0.7812rem] font-semibold text-[var(--text-muted)]">
            {saveState === "saving" ? "Đang lưu…" : saveState === "saved" ? "✓ Đã lưu" : saveState === "error" ? "⚠ Chưa lưu" : ""}
          </span>
          {timer ? <FillTimer end={timer.end} start={timer.start} /> : null}
        </div>
      </div>

      {!plan ? (
        <EmptyState
          description={
            data.canCreate
              ? "Đang tạo bảng…"
              : `Tháng ${monthLabel(data.month)} chưa có bảng kế hoạch. Bảng chỉ tạo được từ tháng trước đến 2 tháng tới.`
          }
          title="Chưa có bảng tháng"
        />
      ) : (
        <>
          <V10WorkflowStepper steps={workflowSteps} />
          {status === "returned" && plan.returnReason ? (
            <Alert tone="danger">
              Quản đốc trả lại{plan.returnedAt ? ` lúc ${formatVnDateTime(plan.returnedAt)}` : ""}: {plan.returnReason}
            </Alert>
          ) : null}
          {status === "approved" && plan.qdNote ? (
            <Alert tone="info">
              Nhận xét của Quản đốc{plan.qdByName ? ` (${plan.qdByName})` : ""} khi duyệt: {plan.qdNote}
            </Alert>
          ) : null}
          {status === "draft" && plan.reopenReason ? (
            <Alert tone="warning">
              {plan.reopenedByName ?? "Quản đốc"} mở lại bảng đã duyệt: {plan.reopenReason}
            </Alert>
          ) : null}

          {myGridRow ? (
            <div className="flex items-center justify-between gap-2 md:hidden">
              <V10PillTabs
                activeKey={activeMobileView}
                ariaLabel="Chế độ xem trên di động"
                items={[
                  { key: "my", label: "Lịch của tôi" },
                  { key: "unit", label: `Bảng đơn vị (${gridRows.length})` }
                ]}
                onChange={(key) => {
                  setShowAllCodesSheet(false);
                  setMobileView(key as "my" | "unit");
                }}
                size="sm"
              />
            </div>
          ) : null}

          <div className="flex flex-col gap-3.5 sm:gap-4">
            {(hasNoteInput || hasActionButtons) ? (
              <div className="v10-card order-2 flex flex-col gap-3 p-3.5 sm:p-4 md:order-1">
                <div className="flex flex-wrap items-start gap-2.5">
                  {hasNoteInput && myLocal ? (
                    <Textarea
                      aria-label="Lý do, nơi nghỉ của tôi"
                      className="!min-h-0 flex-[1_1_18rem] py-2 text-sm"
                      onChange={(event) => onNote(me.employeeId, event.target.value)}
                      placeholder="Lý do, nơi nghỉ (nếu có)…"
                      rows={Math.min(4, Math.max(1, myLocal.note.split("\n").length))}
                      value={myLocal.note}
                    />
                  ) : null}
                  {hasActionButtons ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {myRow && open && myRow.canEdit && myNeedsConfirm ? (
                        myLocal?.confirmedAt ? (
                          <Button onClick={() => void runAction("unconfirm")} variant="secondary">
                            ✓ Đã xác nhận · sửa lại
                          </Button>
                        ) : (
                          // Trưởng đơn vị: nút chính là "Duyệt & gửi", xác nhận dòng mình là nút phụ (tránh 2 nút chính cạnh nhau).
                          <Button onClick={confirm} variant={permissions.approveL1 && open ? "secondary" : "primary"}>
                            Xác nhận đã điền
                          </Button>
                        )
                      ) : null}
                      {permissions.approveL1 && open ? <Button onClick={approveL1}>Duyệt &amp; gửi Quản đốc</Button> : null}
                      {qdCanApprove ? <Button onClick={approveL2}>Quản đốc duyệt</Button> : null}
                      {permissions.returnPlan && qdCanApprove ? (
                        <Button onClick={returnPlan} variant="danger">
                          Trả lại
                        </Button>
                      ) : null}
                      {permissions.reopen && status === "approved" ? (
                        <Button onClick={reopen} variant="secondary">
                          Mở lại bảng
                        </Button>
                      ) : null}
                      {myRow?.canRequestChange ? (
                        <Button onClick={openChangeRequest} variant="secondary">
                          Đề nghị đổi
                        </Button>
                      ) : null}
                      {permissions.exportAnnex ? (
                        <Button onClick={() => onOpenAnnex(data.unit.id)} variant="secondary">
                          Xem phụ lục
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <details className={`${styles.help} hidden md:block`}>
                  <summary>Cách nhập nhanh: gõ mã, kéo chọn, dán từ Excel, hoàn tác</summary>
                  <ul>
                    <li>
                      Gõ mã rồi <kbd>Enter</kbd>, gõ không dấu được (vd <kbd>P</kbd> <kbd>CT</kbd> <kbd>DT</kbd>=ĐT, <kbd>n.472</kbd>)
                    </li>
                    <li>Kéo chọn nhiều ngày rồi gõ mã 1 lần</li>
                    <li>
                      Kéo <b>ô vuông xanh</b> ở góc ô để chép sang ô bên cạnh
                    </li>
                    <li>
                      <kbd>Ctrl</kbd>+<kbd>V</kbd> dán vùng chép từ Excel
                    </li>
                    <li>
                      <kbd>Delete</kbd> trả ô về mặc định
                    </li>
                    <li>
                      <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd> hoàn tác, làm lại
                    </li>
                  </ul>
                </details>
              </div>
            ) : null}

            <div className="order-1 md:order-2">
              {activeMobileView === "my" && myGridRow ? (
                <div className="md:hidden">
                  <LeaveMobileCalendar
                    codeMap={codeLookup}
                    codes={codes}
                    holidays={holidays}
                    month={data.month}
                    multiSelect={calendarMultiSelect}
                    onClearSelection={() => setSelectedCalendarDays(new Set())}
                    onSelectDay={onSelectCalendarDay}
                    onToggleMultiSelect={() => setCalendarMultiSelect((prev) => !prev)}
                    row={myGridRow}
                    selectedDays={selectedCalendarDays}
                  />
                </div>
              ) : null}

              <div className={activeMobileView === "my" && myGridRow ? "hidden md:block" : undefined}>
                <LeaveGrid
                  codes={codes}
                  holidays={holidays}
                  meId={me.employeeId}
                  month={data.month}
                  onChange={applyChanges}
                  onNote={onNote}
                  onRedo={onRedo}
                  onSelectionChange={setGridSelection}
                  onToast={toast.show}
                  onUndo={onUndo}
                  ref={gridRef}
                  rows={gridRows}
                  sumColumns={sumColumns}
                />
              </div>
            </div>
          </div>

          {gridRows.some((row) => row.canEdit) ? (
            <>
              <details className="v10-card p-3.5 md:hidden">
                <summary className="cursor-pointer text-[0.8125rem] font-semibold text-[var(--foreground)]">
                  Chú giải đầy đủ các ký hiệu chấm công
                </summary>
                <div className={`mt-3 ${styles.palette}`}>
                  {groupLeaveCodes(codes).map((group) => (
                    <div className={styles.paletteGroup} key={group.key}>
                      <span className={styles.paletteLabel}>{group.label}</span>
                      <div className={styles.paletteItems}>
                        {group.codes.map((code) => (
                          <button
                            key={code.code}
                            onClick={() => {
                              if (mobilePickerMode) applyMobilePickedCode(code.code);
                            }}
                            type="button"
                          >
                            <CodeChip code={code.code} codes={codeLookup} />
                            <span>{code.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </details>

              <div className="hidden md:block">
                <div aria-label="Bấm mã để điền vào các ô đang chọn" className={`v10-card p-4 ${styles.palette}`} role="group">
                  <div className={styles.paletteHeader}>
                    <div>
                      <h3 className="text-[0.8438rem] font-semibold text-[var(--foreground)]">Chú giải &amp; điền nhanh</h3>
                      <p className="text-[0.75rem] text-[var(--text-muted)]">Chọn một hoặc nhiều ô trên bảng rồi bấm mã bên dưới</p>
                    </div>
                    <button
                      className={styles.palClear}
                      onClick={() => gridRef.current?.applyCode("")}
                      onMouseDown={(event) => event.preventDefault()}
                      type="button"
                    >
                      Để trống ô đang chọn
                    </button>
                  </div>
                  {groupLeaveCodes(codes).map((group) => (
                    <div className={styles.paletteGroup} key={group.key}>
                      <span className={styles.paletteLabel}>{group.label}</span>
                      <div className={styles.paletteItems}>
                        {group.codes.map((code) => (
                          <button
                            key={code.code}
                            onClick={() => gridRef.current?.applyCode(code.code)}
                            onMouseDown={(event) => event.preventDefault()}
                            title={`${code.name} · gõ ${code.typingKey}`}
                            type="button"
                          >
                            <CodeChip code={code.code} codes={codeLookup} />
                            <span>{code.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : null}

          {mobilePickerMode && typeof document !== "undefined"
            ? createPortal(
                <div
                  aria-label="Thanh điền mã nhanh trên di động"
                  className="v10-dialog fixed inset-x-3 bottom-[calc(5.25rem+var(--safe-bottom))] z-[45] rounded-2xl p-2.5 md:hidden print:hidden"
                  role="region"
                >
                  <div className="flex items-center justify-between gap-2 pb-2">
                    <span className="truncate text-[0.75rem] font-semibold text-[var(--foreground)]">{mobilePickerTitle}</span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        className="focus-ring v10-nowrap rounded-lg border border-dashed border-[var(--v10-card-outer-ring)] px-2 py-1 text-[0.7188rem] font-semibold text-[var(--text-muted)] hover:text-[var(--foreground)]"
                        onClick={() => applyMobilePickedCode("")}
                        onMouseDown={(event) => event.preventDefault()}
                        type="button"
                      >
                        Xóa ô
                      </button>
                      <button
                        className="focus-ring v10-nowrap rounded-lg border border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] px-2 py-1 text-[0.7188rem] font-semibold text-[var(--v10-emerald-strong)]"
                        onClick={() => setShowAllCodesSheet(true)}
                        type="button"
                      >
                        Tất cả mã
                      </button>
                      <button
                        aria-label="Đóng thanh chọn mã"
                        className="focus-ring inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--v10-card-outer-ring)] text-sm font-semibold text-[var(--text-muted)]"
                        onClick={clearMobileSelection}
                        type="button"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5">
                    {quickPickCodes.map((code) => (
                      <button
                        className="focus-ring v10-nowrap inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--v10-card-outer-ring)] bg-[var(--v10-card-solid)] px-2.5 py-1.5 text-[0.75rem] font-semibold text-[var(--foreground)] shadow-2xs active:scale-95"
                        key={code.code}
                        onClick={() => applyMobilePickedCode(code.code)}
                        onMouseDown={(event) => event.preventDefault()}
                        type="button"
                      >
                        <CodeChip code={code.code} codes={codeLookup} />
                        <span>{code.name}</span>
                      </button>
                    ))}
                  </div>
                </div>,
                document.body
              )
            : null}

          {showAllCodesSheet && mobilePickerMode ? (
            <Dialog
              className="sm:max-w-lg"
              description={mobilePickerTitle}
              onClose={() => setShowAllCodesSheet(false)}
              title="Chọn ký hiệu chấm công"
            >
              <div className="flex max-h-[65dvh] flex-col gap-3 overflow-y-auto pr-0.5">
                {groupLeaveCodes(codes).map((group) => (
                  <div className="space-y-1.5" key={group.key}>
                    <p className="text-[0.6875rem] font-bold uppercase tracking-[0.04em] text-[var(--text-soft)]">{group.label}</p>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {group.codes.map((code) => (
                        <button
                          className="v10-subcard focus-ring flex min-h-10 items-center gap-2 px-2.5 py-1.5 text-left text-[0.7812rem] font-medium text-[var(--foreground)] hover:border-[var(--v10-emerald)]"
                          key={code.code}
                          onClick={() => applyMobilePickedCode(code.code)}
                          type="button"
                        >
                          <CodeChip code={code.code} codes={codeLookup} />
                          <span className="min-w-0 flex-1">{code.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex justify-between gap-2 border-t border-[var(--v10-card-outer-ring)] pt-3">
                <Button onClick={() => applyMobilePickedCode("")} size="sm" variant="secondary">
                  Để trống ô đang chọn
                </Button>
                <Button onClick={() => setShowAllCodesSheet(false)} size="sm" variant="ghost">
                  Đóng
                </Button>
              </div>
            </Dialog>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            <Widget>
              <WidgetHeader
                subtitle={errors.length ? `${errors.length} lỗi chặn duyệt` : "Không có lỗi chặn duyệt"}
                title="Kiểm tra tự động"
                tone={errors.length ? "danger" : "success"}
              />
              <ul className={`${styles.issues} mt-3`}>
                {rowState.issues.length ? (
                  rowState.issues.map((issue, index) => (
                    <li key={`${issue.employeeId}-${index}`}>
                      <button
                        className={issue.level === "error" ? styles.issueError : styles.issueWarn}
                        onClick={() => {
                          if (issue.day === "note") {
                            document.querySelector<HTMLTextAreaElement>(`textarea[data-note="${issue.employeeId}"]`)?.focus();
                          } else {
                            gridRef.current?.focusCell(issue.employeeId, Math.max(0, issue.day));
                          }
                        }}
                        type="button"
                      >
                        {issue.level === "error" ? "⛔ Lỗi" : "⚠ Lưu ý"} · {issue.message}
                      </button>
                    </li>
                  ))
                ) : (
                  <li className="text-sm text-[var(--text-muted)]">Không có lỗi.</li>
                )}
              </ul>
            </Widget>
            <Widget>
              <WidgetHeader subtitle="Duyệt, trả lại, mở lại, sửa ô" title="Lịch sử" />
              {permissions.viewAudit ? (
                <ol className="mt-3 max-h-64 space-y-1 overflow-auto text-sm">
                  {data.audit.length ? (
                    data.audit.map((item, index) => (
                      <li key={index}>
                        <span className="tabular-nums text-[var(--text-muted)]">{item.at}</span> · <b>{item.actorName}</b>: {item.text}
                      </li>
                    ))
                  ) : (
                    <li className="text-[var(--text-muted)]">Chưa có.</li>
                  )}
                </ol>
              ) : (
                <p className="mt-3 text-sm text-[var(--text-muted)]">
                  {plan.l1ByName ? `${headTitle} duyệt: ${plan.l1ByName} · ${formatVnDateTime(plan.l1At)}. ` : ""}
                  {plan.qdByName ? `Quản đốc duyệt: ${plan.qdByName} · ${formatVnDateTime(plan.qdAt)}${plan.qdNote ? ` · Nhận xét: ${plan.qdNote}` : ""}.` : ""}
                  {!plan.l1ByName && !plan.qdByName ? "Chưa duyệt." : ""}
                </p>
              )}
            </Widget>
          </div>

          {data.changeRequests.length ? (
            <ChangeRequestList onDone={load} requests={data.changeRequests} toast={toast.show} />
          ) : null}
        </>
      )}

      {changeDialog && plan && myRow ? (
        <ChangeRequestDialog
          codes={codes}
          days={changeDialog.days}
          onClose={() => setChangeDialog(null)}
          onSent={() => {
            setChangeDialog(null);
            toast.show("Đã gửi đề nghị đổi");
            void load();
          }}
          planId={plan.id}
          currentCells={myLocal?.cells ?? myRow.cells}
        />
      ) : null}
      <PromptDialog onClose={() => setPrompt(null)} request={prompt} />
      <Toast message={toast.message} />
    </div>
  );
};

export const ChangeRequestList = ({
  requests,
  onDone,
  toast
}: {
  readonly requests: readonly LeaveChangeRequestView[];
  readonly onDone: () => void | Promise<void>;
  readonly toast: (message: string) => void;
}): React.ReactElement => {
  const [prompt, setPrompt] = useState<PromptRequest | null>(null);
  const decide = async (id: string, decision: "approved" | "rejected", note = ""): Promise<void> => {
    const result = await fetchJson(`/api/xuong/nghi-phep/de-nghi-doi/${id}`, {
      method: "POST",
      body: JSON.stringify({ decision, note })
    });
    if (!result.ok) {
      toast(result.error);
      return;
    }
    toast(decision === "approved" ? "Đã cập nhật kế hoạch, ô được đánh dấu điều chỉnh" : "Đã từ chối");
    await onDone();
  };
  const statusBadge = {
    pending: <Badge tone="info">Chờ duyệt</Badge>,
    approved: <Badge tone="success">Đã duyệt</Badge>,
    rejected: <Badge tone="danger">Từ chối</Badge>
  } as const;
  return (
    <Widget>
      <WidgetHeader subtitle="Sau khi bảng đã duyệt" title="Đề nghị đổi kế hoạch" />
      <div className="v10-table-wrap mt-3">
        <table className="v10-table">
          <thead>
            <tr>
              <th>Người</th>
              <th>Ngày</th>
              <th>Đổi</th>
              <th>Lý do</th>
              <th>Trạng thái</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {requests.map((request) => (
              <tr className="align-top" key={request.id}>
                <td>
                  <b className="font-semibold">{request.employeeName}</b>
                  <div className="text-[0.75rem] text-[var(--text-muted)]">
                    {request.unitName} · {monthLabel(request.month)}
                  </div>
                </td>
                <td className="tabular-nums">{request.days.join(", ")}</td>
                <td>
                  {request.oldCodes.map((code) => code || "trống").join(", ")} → <b>{request.newCode || "trống"}</b>
                </td>
                <td>{request.reason}</td>
                <td>
                  {statusBadge[request.status]}
                  {request.decidedByName ? (
                    <div className="mt-1 text-[0.75rem] text-[var(--text-muted)]">
                      {request.decidedByName}
                      {request.decideNote ? `: ${request.decideNote}` : ""}
                    </div>
                  ) : null}
                </td>
                <td>
                  {request.canDecide ? (
                    <div className="flex flex-wrap gap-1.5">
                      <Button onClick={() => void decide(request.id, "approved")} size="sm">
                        Duyệt
                      </Button>
                      <Button
                        onClick={() =>
                          setPrompt({
                            title: "Từ chối đề nghị đổi",
                            description: `${request.employeeName} · ngày ${request.days.join(", ")}`,
                            confirmLabel: "Từ chối",
                            needText: true,
                            danger: true,
                            placeholder: "Lý do từ chối",
                            onConfirm: (note) => void decide(request.id, "rejected", note)
                          })
                        }
                        size="sm"
                        variant="danger"
                      >
                        Từ chối
                      </Button>
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <PromptDialog onClose={() => setPrompt(null)} request={prompt} />
    </Widget>
  );
};

const ChangeRequestDialog = ({
  planId,
  days,
  codes,
  currentCells,
  onClose,
  onSent
}: {
  readonly planId: string;
  readonly days: readonly number[];
  readonly codes: LeavePlanResponse["codes"];
  readonly currentCells: readonly string[];
  readonly onClose: () => void;
  readonly onSent: () => void;
}): React.ReactElement => {
  const [code, setCode] = useState("P");
  const [custom, setCustom] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const value = custom.trim() ? parseLeaveInput(custom, codes) : code;
  const submit = async (): Promise<void> => {
    if (value === null) {
      setError(`Không có mã "${custom}"`);
      return;
    }
    setBusy(true);
    const result = await fetchJson("/api/xuong/nghi-phep/de-nghi-doi", {
      method: "POST",
      body: JSON.stringify({ planId, days, newCode: value, reason })
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSent();
  };
  return (
    <PromptlessDialog onClose={onClose} title="Đề nghị đổi kế hoạch">
      <p className="text-sm">
        Ngày <b className="tabular-nums">{days.join(", ")}</b> · hiện tại:{" "}
        {days.map((day) => currentCells[day - 1] || "trống").join(", ")}
      </p>
      <label className="flex flex-col gap-1.5 text-[0.8125rem] font-medium text-[var(--text-muted)]">
        Mã mới
        <Select onChange={(event) => setCode(event.target.value)} value={code}>
          {activeCodes(codes).map((item) => (
            <option key={item.code} value={item.code}>
              {item.code} · {item.name}
            </option>
          ))}
          <option value="">Để trống</option>
        </Select>
      </label>
      <label className="flex flex-col gap-1.5 text-[0.8125rem] font-medium text-[var(--text-muted)]">
        Hoặc gõ mã ghép (vd P N.472)
        <Input
          onChange={(event) => setCustom(event.target.value)}
          value={custom}
        />
      </label>
      <Textarea aria-label="Lý do" className="min-h-20" onChange={(event) => setReason(event.target.value)} placeholder="Lý do" value={reason} />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose} variant="secondary">
          Hủy
        </Button>
        <Button disabled={busy || !reason.trim()} onClick={() => void submit()}>
          Gửi đề nghị
        </Button>
      </div>
    </PromptlessDialog>
  );
};


const PromptlessDialog = ({
  title,
  onClose,
  children
}: {
  readonly title: string;
  readonly onClose: () => void;
  readonly children: React.ReactNode;
}): React.ReactElement => (
  <Dialog onClose={onClose} title={title}>
    <div className="flex flex-col gap-3">{children}</div>
  </Dialog>
);
