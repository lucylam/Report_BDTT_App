"use client";

/**
 * Lưới kế hoạch tháng thao tác như Excel (docs/03 mục 4):
 * gõ mã + Enter, kéo chọn / Shift + mũi tên, Ctrl+C/V (TSV từ Excel), kéo ô góc để chép,
 * Delete về mặc định, Ctrl+Z/Y, Ctrl+D/R, F2, bấm mã trên thanh mã.
 * Hiệu năng: dòng memo (chỉ dòng đổi mới render lại); vùng chọn tô bằng thuộc tính data-* trên DOM.
 */
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type TouchEvent as ReactTouchEvent
} from "react";
import { dayKey, dayOfWeek, isWeekend, WEEKDAY_SHORT, type MonthKey } from "@/lib/xuong/leave/calendar";
import { LEAVE_SUM_SHORT, leaveBaseCode, matchLeaveCodes, normalizeCompound, parseLeaveInput } from "@/lib/xuong/leave/codes";
import { pasteGrid, tilesSelection } from "@/lib/xuong/leave/clipboard";
import { leaveRowSums } from "@/lib/xuong/leave/sums";
import type { LeaveBalance, LeaveCode, LeavePerson, LeaveSumColumn } from "@/lib/xuong/leave/types";
import { CodeChip, codeChipClass } from "./CodeChip";
import styles from "./leave.module.css";

export interface GridRowData {
  readonly person: LeavePerson;
  readonly cells: readonly string[];
  readonly defaults: readonly string[];
  readonly note: string;
  readonly canEdit: boolean;
  readonly confirmed: boolean;
  readonly adjustedDays: readonly number[];
  readonly pendingDays: ReadonlySet<number>;
  readonly balance: LeaveBalance | null;
  readonly noteMissing: boolean;
}

export interface CellChange {
  readonly employeeId: string;
  readonly day: number;
  readonly value: string;
}

export interface Selection {
  readonly r0: number;
  readonly r1: number;
  readonly c0: number;
  readonly c1: number;
  /** Ô đang trỏ. */
  readonly fr: number;
  readonly fc: number;
}

export interface LeaveGridHandle {
  readonly getSelection: () => Selection | null;
  readonly applyCode: (code: string) => void;
  readonly clearSelection: () => void;
  readonly focusCell: (employeeId: string, day: number) => void;
  readonly focus: () => void;
}

interface LeaveGridProps {
  readonly month: MonthKey;
  readonly rows: readonly GridRowData[];
  readonly codes: readonly LeaveCode[];
  readonly holidays: ReadonlyMap<string, string>;
  readonly meId: string;
  readonly sumColumns: readonly LeaveSumColumn[];
  readonly onChange: (changes: readonly CellChange[], label?: string) => void;
  readonly onNote: (employeeId: string, note: string) => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onToast: (message: string) => void;
  readonly onSelectionChange?: (selection: Selection | null) => void;
}

interface Anchor {
  ar: number;
  ac: number;
  fr: number;
  fc: number;
}

interface EditorState {
  readonly buffer: string;
  readonly highlight: number;
}

const formatNumber = (value: number): string => String(value).replace(".", ",");

const sameSet = (a: ReadonlySet<number>, b: ReadonlySet<number>): boolean =>
  a === b || (a.size === b.size && [...a].every((item) => b.has(item)));

const sameBalance = (a: LeaveBalance | null, b: LeaveBalance | null): boolean =>
  a === b || (a !== null && b !== null && a.phepCon === b.phepCon && a.gioNbCon === b.gioNbCon && a.phepDk === b.phepDk);

/** So sánh nội dung dòng để dòng không đổi không render lại (kể cả khi object mới). */
function sameRowProps(prev: GridRowProps, next: GridRowProps): boolean {
  const a = prev.row;
  const b = next.row;
  return (
    prev.index === next.index &&
    prev.month === next.month &&
    prev.holidays === next.holidays &&
    prev.codeMap === next.codeMap &&
    prev.sumColumns === next.sumColumns &&
    prev.isMe === next.isMe &&
    prev.onNote === next.onNote &&
    (a === b ||
      (a.person === b.person &&
        a.cells === b.cells &&
        a.defaults === b.defaults &&
        a.note === b.note &&
        a.canEdit === b.canEdit &&
        a.confirmed === b.confirmed &&
        a.adjustedDays === b.adjustedDays &&
        a.noteMissing === b.noteMissing &&
        sameSet(a.pendingDays, b.pendingDays) &&
        sameBalance(a.balance, b.balance)))
  );
}

interface GridRowProps {
  readonly row: GridRowData;
  readonly index: number;
  readonly month: MonthKey;
  readonly holidays: ReadonlyMap<string, string>;
  readonly codeMap: ReadonlyMap<string, LeaveCode>;
  readonly sumColumns: readonly LeaveSumColumn[];
  readonly isMe: boolean;
  readonly onNote: (employeeId: string, note: string) => void;
}

const GridRow = memo(function GridRow({
  row,
  index,
  month,
  holidays,
  codeMap,
  sumColumns,
  isMe,
  onNote
}: GridRowProps): React.ReactElement {
  const sums = useMemo(() => leaveRowSums(row.cells, [...codeMap.values()]), [row.cells, codeMap]);
  const balance = row.balance;
  const adjusted = useMemo(() => new Set(row.adjustedDays), [row.adjustedDays]);
  const { person } = row;
  return (
    <tr className={isMe ? styles.me : undefined} data-row={person.id}>
      <td className={styles.name} data-rh={index} title="Bấm để chọn cả dòng (chép bằng Ctrl+C)">
        <b>
          <span className="v10-nowrap overflow-hidden text-ellipsis">{person.fullName}</span>
          {row.confirmed ? (
            <span aria-label="Đã xác nhận" className={styles.ok} title="Đã xác nhận đã điền">
              ✓
            </span>
          ) : null}
        </b>
        <small>
          {person.id}
          {person.title ? ` · ${person.title}` : ""}
          {person.workMode === "shift" && person.crew ? ` · kíp ${person.crew}` : ""}
        </small>
      </td>
      {row.cells.map((cell, day) => {
        const iso = dayKey(month, day);
        const className = [
          styles.day,
          isWeekend(month, day) ? styles.wk : "",
          holidays.has(iso) ? styles.hol : "",
          row.canEdit ? "" : styles.lock,
          row.pendingDays.has(day) ? styles.pending : "",
          adjusted.has(day) ? styles.adjusted : ""
        ]
          .filter(Boolean)
          .join(" ");
        return (
          <td
            aria-label={`${person.fullName}, ngày ${day + 1}: ${cell || "trống"}${adjusted.has(day) ? ", đã điều chỉnh" : ""}`}
            className={className}
            data-c={day}
            data-r={index}
            key={day}
            title={adjusted.has(day) ? "Đã điều chỉnh qua đề nghị đổi" : undefined}
          >
            <CodeChip code={cell} codes={codeMap} />
          </td>
        );
      })}
      {sumColumns.map((key, i) => (
        <td className={`${styles.sum} ${sums[key] ? styles.sumStrong : ""} ${i === 0 ? styles.groupStart : ""}`} key={key}>
          {sums[key] || ""}
        </td>
      ))}
      <td className={`${styles.sum} ${styles.groupStart}`}>{balance ? formatNumber(balance.phepConTruoc) : "—"}</td>
      <td className={`${styles.sum} ${styles.sumStrong}`}>{balance?.phepDk ? formatNumber(balance.phepDk) : ""}</td>
      <td className={`${styles.sum} ${styles.sumStrong} ${balance && balance.phepCon < 0 ? styles.bad : ""}`}>
        {balance ? formatNumber(balance.phepCon) : ""}
      </td>
      <td className={`${styles.sum} ${styles.groupStart}`}>{balance ? formatNumber(balance.gioNbConTruoc) : "—"}</td>
      <td className={`${styles.sum} ${styles.sumStrong}`}>{balance?.gioNbDk ? formatNumber(balance.gioNbDk) : ""}</td>
      <td className={`${styles.sum} ${styles.sumStrong} ${balance && balance.gioNbCon < 0 ? styles.bad : ""}`}>
        {balance ? formatNumber(balance.gioNbCon) : ""}
      </td>
      <td className={`${styles.noteCell} ${styles.groupStart} ${row.noteMissing ? styles.noteMissing : ""}`}>
        <textarea
          aria-label={`Lý do, nơi nghỉ của ${person.fullName}`}
          data-note={person.id}
          disabled={!row.canEdit}
          onChange={(event) => onNote(person.id, event.target.value)}
          placeholder={row.canEdit ? "Lý do, nơi nghỉ" : ""}
          rows={Math.min(3, Math.max(1, row.note.split("\n").length))}
          value={row.note}
        />
      </td>
    </tr>
  );
}, sameRowProps);

export const LeaveGrid = forwardRef<LeaveGridHandle, LeaveGridProps>(function LeaveGrid(
  { month, rows, codes, holidays, meId, sumColumns, onChange, onNote, onUndo, onRedo, onToast, onSelectionChange },
  ref
) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const selRef = useRef<Anchor | null>(null);
  const lastNotifiedSelRef = useRef<string>("");
  const painted = useRef<Element[]>([]);
  const dragRef = useRef<"select" | "rows" | "fill" | null>(null);
  // Bản chép gần nhất trong bảng: dùng khi trình duyệt không đưa được dữ liệu qua clipboard.
  const copiedRef = useRef<string | null>(null);
  const fillTarget = useRef<Selection | null>(null);
  const lastTouch = useRef(0);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [editorPos, setEditorPos] = useState<{ left: number; top: number } | null>(null);
  const totalDays = rows[0]?.cells.length ?? 0;
  const totalDaysRef = useRef(totalDays);
  totalDaysRef.current = totalDays;
  const codeMap = useMemo(() => new Map(codes.map((code) => [code.code, code])), [codes]);
  const rowsRef = useRef(rows);
  useLayoutEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  const onSelectionChangeRef = useRef(onSelectionChange);
  useLayoutEffect(() => {
    onSelectionChangeRef.current = onSelectionChange;
  }, [onSelectionChange]);

  const range = useCallback((): Selection | null => {
    const sel = selRef.current;
    if (!sel) return null;
    return {
      r0: Math.min(sel.ar, sel.fr),
      r1: Math.max(sel.ar, sel.fr),
      c0: Math.min(sel.ac, sel.fc),
      c1: Math.max(sel.ac, sel.fc),
      fr: sel.fr,
      fc: sel.fc
    };
  }, []);

  const cellEl = useCallback(
    (r: number, c: number): HTMLElement | null =>
      wrapRef.current?.querySelector<HTMLElement>(`td[data-r="${r}"][data-c="${c}"]`) ?? null,
    []
  );

  const relRect = useCallback((el: HTMLElement) => {
    const wrap = wrapRef.current as HTMLDivElement;
    const a = el.getBoundingClientRect();
    const g = wrap.getBoundingClientRect();
    return { l: a.left - g.left + wrap.scrollLeft, t: a.top - g.top + wrap.scrollTop, w: a.width, h: a.height };
  }, []);

  const paint = useCallback((): void => {
    for (const el of painted.current) {
      el.removeAttribute("data-sel");
      el.removeAttribute("data-foc");
      el.removeAttribute("data-fill");
    }
    painted.current = [];
    const R = range();
    const selKey = R ? `${R.r0}:${R.r1}:${R.c0}:${R.c1}:${R.fr}:${R.fc}` : "";
    if (selKey !== lastNotifiedSelRef.current) {
      lastNotifiedSelRef.current = selKey;
      onSelectionChangeRef.current?.(R);
    }
    const handle = fillRef.current;
    if (!R) {
      if (handle) handle.style.display = "none";
      return;
    }
    for (let r = R.r0; r <= R.r1; r += 1) {
      for (let c = R.c0; c <= R.c1; c += 1) {
        const el = cellEl(r, c);
        if (el) {
          el.setAttribute("data-sel", "");
          painted.current.push(el);
        }
      }
    }
    if (R.c0 === 0 && R.c1 === totalDaysRef.current - 1) {
      for (let r = R.r0; r <= R.r1; r += 1) {
        const head = wrapRef.current?.querySelector(`td[data-rh="${r}"]`);
        if (head) {
          head.setAttribute("data-sel", "");
          painted.current.push(head);
        }
      }
    }
    const focus = cellEl(R.fr, R.fc);
    if (focus) focus.setAttribute("data-foc", "");
    const F = fillTarget.current;
    if (F) {
      for (let r = F.r0; r <= F.r1; r += 1) {
        for (let c = F.c0; c <= F.c1; c += 1) {
          const el = cellEl(r, c);
          if (el) {
            el.setAttribute("data-fill", "");
            painted.current.push(el);
          }
        }
      }
    }
    const last = cellEl(R.r1, R.c1);
    const anyEditable = rowsRef.current.slice(R.r0, R.r1 + 1).some((row) => row.canEdit);
    if (handle) {
      if (last && anyEditable) {
        const q = relRect(last);
        handle.style.display = "block";
        handle.style.left = `${q.l + q.w - 6}px`;
        handle.style.top = `${q.t + q.h - 6}px`;
      } else {
        handle.style.display = "none";
      }
    }
  }, [cellEl, range, relRect]);

  const scrollToFocus = useCallback((): void => {
    const wrap = wrapRef.current;
    const sel = selRef.current;
    if (!wrap || !sel) return;
    const el = cellEl(sel.fr, sel.fc);
    if (!el) return;
    const q = relRect(el);
    const nameWidth = (wrap.querySelector("th") as HTMLElement | null)?.offsetWidth ?? 200;
    const headHeight = (wrap.querySelector("thead") as HTMLElement | null)?.offsetHeight ?? 52;
    if (q.l - nameWidth < wrap.scrollLeft) wrap.scrollLeft = q.l - nameWidth;
    else if (q.l + q.w > wrap.scrollLeft + wrap.clientWidth) wrap.scrollLeft = q.l + q.w - wrap.clientWidth + 4;
    if (q.t - headHeight < wrap.scrollTop) wrap.scrollTop = q.t - headHeight;
    else if (q.t + q.h > wrap.scrollTop + wrap.clientHeight) wrap.scrollTop = q.t + q.h - wrap.clientHeight + 4;
  }, [cellEl, relRect]);

  const placeEditor = useCallback((): void => {
    const wrap = wrapRef.current;
    const sel = selRef.current;
    if (!wrap || !sel) return;
    const el = cellEl(sel.fr, sel.fc);
    if (!el) return;
    const q = relRect(el);
    setEditorPos({ left: Math.max(0, Math.min(q.l, wrap.scrollLeft + wrap.clientWidth - 250)), top: q.t + q.h + 2 });
  }, [cellEl, relRect]);

  // Chọn ô ban đầu: dòng của tôi, ngày làm việc đầu tiên.
  useEffect(() => {
    if (selRef.current || !rows.length) return;
    const mine = Math.max(0, rows.findIndex((row) => row.person.id === meId));
    const firstWork = rows[mine].cells.findIndex((_, day) => !isWeekend(month, day));
    const c = Math.max(0, firstWork);
    selRef.current = { ar: mine, ac: c, fr: mine, fc: c };
    paint();
  }, [meId, month, paint, rows]);

  // Dòng đổi → DOM ô vẫn giữ (cùng key), nhưng sau khi đổi số dòng cần tô lại.
  useEffect(() => {
    const sel = selRef.current;
    if (sel) {
      const maxR = Math.max(0, rows.length - 1);
      const maxC = Math.max(0, totalDays - 1);
      selRef.current = {
        ar: Math.min(sel.ar, maxR),
        fr: Math.min(sel.fr, maxR),
        ac: Math.min(sel.ac, maxC),
        fc: Math.min(sel.fc, maxC)
      };
    }
    paint();
  }, [paint, rows, totalDays]);

  const closeEditor = useCallback((): void => {
    setEditor(null);
    setEditorPos(null);
  }, []);

  const openEditor = useCallback(
    (initial: string): void => {
      const R = range();
      if (!R) return;
      if (!rowsRef.current[R.fr]?.canEdit) {
        onToast("Bạn chỉ sửa được dòng của mình khi kế hoạch đang nhập.");
        return;
      }
      setEditor({ buffer: initial, highlight: 0 });
      placeEditor();
    },
    [onToast, placeEditor, range]
  );

  const moveFocus = useCallback(
    (dr: number, dc: number, extend: boolean, jump: boolean): void => {
      const sel = selRef.current;
      if (!sel) return;
      const maxR = rowsRef.current.length - 1;
      const maxC = totalDays - 1;
      let r = sel.fr;
      let c = sel.fc;
      if (jump) {
        if (dc) c = dc > 0 ? maxC : 0;
        if (dr) r = dr > 0 ? maxR : 0;
      } else {
        r = Math.max(0, Math.min(maxR, r + dr));
        c = Math.max(0, Math.min(maxC, c + dc));
      }
      selRef.current = extend ? { ...sel, fr: r, fc: c } : { ar: r, ac: c, fr: r, fc: c };
      paint();
      scrollToFocus();
    },
    [paint, scrollToFocus, totalDays]
  );

  const applyToRange = useCallback(
    (value: (r: number, c: number) => string, label?: string): void => {
      const R = range();
      if (!R) return;
      const changes: CellChange[] = [];
      for (let r = R.r0; r <= R.r1; r += 1) {
        const row = rowsRef.current[r];
        for (let c = R.c0; c <= R.c1; c += 1) changes.push({ employeeId: row.person.id, day: c, value: value(r, c) });
      }
      onChange(changes, label);
    },
    [onChange, range]
  );

  const commit = useCallback(
    (code: string, move: "right" | "left" | "none"): void => {
      const R = range();
      if (!R) return;
      const count = (R.r1 - R.r0 + 1) * (R.c1 - R.c0 + 1);
      closeEditor();
      applyToRange(() => code, count > 1 ? `Đã điền ${code || "trống"} cho ${count} ô` : undefined);
      if (move === "right") {
        const next = Math.min(R.c1 + 1, totalDays - 1);
        selRef.current = { ar: R.fr, ac: next, fr: R.fr, fc: next };
        paint();
        scrollToFocus();
      } else if (move === "left") {
        moveFocus(0, -1, false, false);
      }
    },
    [applyToRange, closeEditor, moveFocus, paint, range, scrollToFocus, totalDays]
  );

  const suggestions = useMemo(() => (editor ? matchLeaveCodes(editor.buffer, codes) : []), [codes, editor]);

  const resolveEditor = useCallback((): string | null => {
    if (!editor) return null;
    const compound = normalizeCompound(editor.buffer);
    if (compound) {
      return leaveBaseCode(compound) && codeMap.has(leaveBaseCode(compound) as string) ? compound : null;
    }
    const exact = parseLeaveInput(editor.buffer, codes);
    if (exact && exact !== "") return exact;
    const pick = suggestions[Math.min(editor.highlight, suggestions.length - 1)];
    return pick ? pick.code : null;
  }, [codeMap, codes, editor, suggestions]);

  useImperativeHandle(
    ref,
    () => ({
      getSelection: range,
      applyCode: (code: string) => {
        commit(code, "none");
        wrapRef.current?.focus({ preventScroll: true });
      },
      clearSelection: () => {
        selRef.current = null;
        fillTarget.current = null;
        paint();
      },
      focusCell: (employeeId: string, day: number) => {
        const r = rowsRef.current.findIndex((row) => row.person.id === employeeId);
        if (r < 0) return;
        const c = Math.max(0, Math.min(totalDays - 1, day));
        selRef.current = { ar: r, ac: c, fr: r, fc: c };
        paint();
        wrapRef.current?.focus({ preventScroll: true });
        scrollToFocus();
      },
      focus: () => wrapRef.current?.focus({ preventScroll: true })
    }),
    [commit, paint, range, scrollToFocus, totalDays]
  );

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.target !== wrapRef.current) return;
    const { key } = event;
    const ctrl = event.ctrlKey || event.metaKey;
    if (editor) {
      if (key === "Escape") {
        event.preventDefault();
        closeEditor();
        return;
      }
      if (key === "Backspace") {
        event.preventDefault();
        setEditor({ buffer: editor.buffer.slice(0, -1), highlight: 0 });
        return;
      }
      if (key === "ArrowDown" || key === "ArrowUp") {
        event.preventDefault();
        const next = editor.highlight + (key === "ArrowDown" ? 1 : -1);
        setEditor({ ...editor, highlight: Math.max(0, Math.min(Math.max(0, suggestions.length - 1), next)) });
        return;
      }
      if (key === "Enter" || key === "Tab" || key === "ArrowRight" || key === "ArrowLeft") {
        event.preventDefault();
        const code = resolveEditor();
        if (code === null) {
          onToast(`Không có mã "${editor.buffer}"`);
          return;
        }
        commit(code, key === "ArrowLeft" ? "left" : "right");
        return;
      }
      if (key.length === 1 && !ctrl && /[\p{L}\d./ ]/u.test(key)) {
        event.preventDefault();
        setEditor({ buffer: editor.buffer + key, highlight: 0 });
      }
      return;
    }

    const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[key]) {
      event.preventDefault();
      moveFocus(arrows[key][0], arrows[key][1], event.shiftKey, ctrl);
      return;
    }
    if (key === "Tab" || key === "Enter") {
      event.preventDefault();
      moveFocus(0, event.shiftKey ? -1 : 1, false, false);
      return;
    }
    if (key === "Home" || key === "End") {
      event.preventDefault();
      moveFocus(0, key === "End" ? 1 : -1, event.shiftKey, true);
      return;
    }
    if (key === "Delete" || key === "Backspace") {
      event.preventDefault();
      applyToRange((r, c) => rowsRef.current[r].defaults[c] ?? "", "Đã trả về mặc định");
      return;
    }
    if (ctrl && (key === "z" || key === "Z") && !event.shiftKey) {
      event.preventDefault();
      onUndo();
      return;
    }
    if (ctrl && (key === "y" || key === "Y" || ((key === "z" || key === "Z") && event.shiftKey))) {
      event.preventDefault();
      onRedo();
      return;
    }
    if (ctrl && (key === "d" || key === "D" || key === "r" || key === "R")) {
      event.preventDefault();
      const R = range();
      if (!R) return;
      const right = key.toLowerCase() === "r";
      applyToRange(
        (r, c) => (right ? rowsRef.current[r].cells[R.c0] : rowsRef.current[R.r0].cells[c]) ?? "",
        "Đã chép"
      );
      return;
    }
    if (key === " " && event.shiftKey && !ctrl) {
      event.preventDefault();
      const R = range();
      if (!R) return;
      selRef.current = { ar: R.r0, ac: totalDays - 1, fr: R.r1, fc: 0 };
      paint();
      return;
    }
    if (ctrl && (key === "a" || key === "A")) {
      event.preventDefault();
      selRef.current = { ar: 0, ac: 0, fr: rowsRef.current.length - 1, fc: totalDays - 1 };
      paint();
      return;
    }
    if (key === "F2") {
      event.preventDefault();
      openEditor("");
      return;
    }
    if (key.length === 1 && !ctrl && !event.altKey && /[\p{L}/]/u.test(key)) {
      event.preventDefault();
      openEditor(key);
    }
  };

  const onCopy = (event: ClipboardEvent<HTMLDivElement>): void => {
    if (event.target !== wrapRef.current) return;
    const R = range();
    if (!R) return;
    const lines: string[] = [];
    for (let r = R.r0; r <= R.r1; r += 1) {
      lines.push(rowsRef.current[r].cells.slice(R.c0, R.c1 + 1).join("\t"));
    }
    const text = lines.join("\n");
    copiedRef.current = text;
    event.clipboardData.setData("text/plain", text);
    event.preventDefault();
    const fullRow = R.c0 === 0 && R.c1 === totalDays - 1;
    const who = R.r0 === R.r1 ? ` của ${rowsRef.current[R.r0].person.fullName}` : "";
    onToast(
      fullRow
        ? `Đã chép ${R.r1 - R.r0 + 1} dòng${who}. Chọn dòng của bạn rồi Ctrl+V để dán.`
        : `Đã chép ${(R.r1 - R.r0 + 1) * (R.c1 - R.c0 + 1)} ô${who}`
    );
  };

  const onPaste = (event: ClipboardEvent<HTMLDivElement>): void => {
    if (event.target !== wrapRef.current) return;
    event.preventDefault();
    const raw = event.clipboardData.getData("text/plain") || copiedRef.current || "";
    const text = raw.replace(/\r/g, "").replace(/\n$/, "");
    if (!text) return;
    const R = range();
    if (!R) return;
    const grid = pasteGrid(text);
    let bad = 0;
    const convert = (raw: string): string | undefined => {
      const value = parseLeaveInput(raw, codes);
      if (value === null) {
        bad += 1;
        return undefined;
      }
      return value;
    };
    const changes: CellChange[] = [];
    if (grid.length === 1 && grid[0].length === 1) {
      const value = convert(grid[0][0]);
      if (value !== undefined) {
        for (let r = R.r0; r <= R.r1; r += 1) {
          for (let c = R.c0; c <= R.c1; c += 1) changes.push({ employeeId: rowsRef.current[r].person.id, day: c, value });
        }
      }
    } else if (tilesSelection(grid, R)) {
      // Vùng chọn là bội số của bản chép (vd. chép 1 dòng, chọn 3 dòng) → lặp lại như Excel.
      const h = grid.length;
      const w = grid[0].length;
      for (let r = R.r0; r <= R.r1; r += 1) {
        for (let c = R.c0; c <= R.c1; c += 1) {
          const value = convert(grid[(r - R.r0) % h][(c - R.c0) % w] ?? "");
          if (value !== undefined) changes.push({ employeeId: rowsRef.current[r].person.id, day: c, value });
        }
      }
    } else {
      grid.forEach((line, i) =>
        line.forEach((raw, j) => {
          const r = R.r0 + i;
          const c = R.c0 + j;
          if (r >= rowsRef.current.length || c >= totalDays) return;
          const value = convert(raw);
          if (value !== undefined) changes.push({ employeeId: rowsRef.current[r].person.id, day: c, value });
        })
      );
    }
    onChange(changes, `Đã dán ${changes.length} ô${bad ? `, bỏ ${bad} giá trị không phải mã` : ""}`);
  };

  const rowHeadFromEvent = (target: EventTarget | null): number | null => {
    const td = (target as HTMLElement | null)?.closest?.("td[data-rh]") as HTMLElement | null;
    if (!td || !wrapRef.current?.contains(td)) return null;
    return Number(td.dataset.rh);
  };

  const cellFromEvent = (target: EventTarget | null): { r: number; c: number } | null => {
    const td = (target as HTMLElement | null)?.closest?.("td[data-r]") as HTMLElement | null;
    if (!td || !wrapRef.current?.contains(td)) return null;
    return { r: Number(td.dataset.r), c: Number(td.dataset.c) };
  };

  const onMouseDown = (event: ReactMouseEvent<HTMLDivElement>): void => {
    if (Date.now() - lastTouch.current < 800 || event.button !== 0) return;
    if (event.target === fillRef.current) {
      event.preventDefault();
      dragRef.current = "fill";
      fillTarget.current = null;
      return;
    }
    const head = rowHeadFromEvent(event.target);
    if (head !== null) {
      event.preventDefault();
      wrapRef.current?.focus({ preventScroll: true });
      if (editor) closeEditor();
      const sel = selRef.current;
      const anchor = event.shiftKey && sel ? sel.ar : head;
      selRef.current = { ar: anchor, ac: totalDays - 1, fr: head, fc: 0 };
      dragRef.current = "rows";
      paint();
      return;
    }
    const cell = cellFromEvent(event.target);
    if (!cell) return;
    event.preventDefault();
    wrapRef.current?.focus({ preventScroll: true });
    if (editor) closeEditor();
    const sel = selRef.current;
    selRef.current =
      event.shiftKey && sel ? { ...sel, fr: cell.r, fc: cell.c } : { ar: cell.r, ac: cell.c, fr: cell.r, fc: cell.c };
    dragRef.current = "select";
    paint();
  };

  const onDoubleClick = (event: ReactMouseEvent<HTMLDivElement>): void => {
    if (rowHeadFromEvent(event.target) !== null) return;
    if (cellFromEvent(event.target)) openEditor("");
  };

  useEffect(() => {
    const onMove = (event: MouseEvent): void => {
      if (!dragRef.current) return;
      const el = document.elementFromPoint(event.clientX, event.clientY);
      if (dragRef.current === "rows") {
        const sel = selRef.current;
        const r = rowHeadFromEvent(el) ?? cellFromEvent(el)?.r;
        if (sel && r !== undefined && r !== sel.fr) {
          selRef.current = { ...sel, fr: r };
          paint();
        }
        return;
      }
      const cell = cellFromEvent(el);
      if (!cell) return;
      const sel = selRef.current;
      if (!sel) return;
      if (dragRef.current === "select") {
        if (sel.fr !== cell.r || sel.fc !== cell.c) {
          selRef.current = { ...sel, fr: cell.r, fc: cell.c };
          paint();
        }
        return;
      }
      const S = range() as Selection;
      let to: Selection | null = null;
      if (cell.r > S.r1) to = { r0: S.r1 + 1, r1: cell.r, c0: S.c0, c1: S.c1, fr: 0, fc: 0 };
      else if (cell.c > S.c1) to = { r0: S.r0, r1: S.r1, c0: S.c1 + 1, c1: cell.c, fr: 0, fc: 0 };
      fillTarget.current = to;
      paint();
    };
    const onUp = (): void => {
      const mode = dragRef.current;
      dragRef.current = null;
      if (mode !== "fill") return;
      const S = range();
      const T = fillTarget.current;
      fillTarget.current = null;
      if (!S || !T) {
        paint();
        return;
      }
      const width = S.c1 - S.c0 + 1;
      const height = S.r1 - S.r0 + 1;
      const changes: CellChange[] = [];
      for (let r = T.r0; r <= T.r1; r += 1) {
        for (let c = T.c0; c <= T.c1; c += 1) {
          const sr = T.c0 > S.c1 ? r : S.r0 + ((r - S.r0) % height);
          const sc = T.c0 > S.c1 ? S.c0 + ((c - S.c0) % width) : c;
          changes.push({ employeeId: rowsRef.current[r].person.id, day: c, value: rowsRef.current[sr].cells[sc] ?? "" });
        }
      }
      selRef.current = { ar: Math.min(S.r0, T.r0), ac: Math.min(S.c0, T.c0), fr: Math.max(S.r1, T.r1), fc: Math.max(S.c1, T.c1) };
      onChange(changes, `Đã chép sang ${changes.length} ô`);
      paint();
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    return () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
  }, [onChange, paint, range]);

  // Cảm ứng: chạm chọn ô, chạm ô thứ hai cùng dòng để chọn đoạn.
  const onTouchStart = (event: ReactTouchEvent<HTMLDivElement>): void => {
    const head = rowHeadFromEvent(event.target);
    if (head !== null) {
      lastTouch.current = Date.now();
      selRef.current = { ar: head, ac: totalDays - 1, fr: head, fc: 0 };
      paint();
      return;
    }
    const cell = cellFromEvent(event.target);
    if (!cell) return;
    lastTouch.current = Date.now();
    const sel = selRef.current;
    if (sel && sel.ar === cell.r && sel.fr === cell.r && sel.ac === sel.fc && cell.c !== sel.ac) {
      selRef.current = { ...sel, fr: cell.r, fc: cell.c };
    } else {
      selRef.current = { ar: cell.r, ac: cell.c, fr: cell.r, fc: cell.c };
    }
    paint();
  };

  const days = useMemo(() => Array.from({ length: totalDays }, (_, day) => day), [totalDays]);

  return (
    <div
      aria-label="Bảng kế hoạch tháng. Dùng mũi tên để di chuyển, gõ mã rồi Enter để điền."
      className={styles.gridWrap}
      onCopy={onCopy}
      onDoubleClick={onDoubleClick}
      onKeyDown={onKeyDown}
      onMouseDown={onMouseDown}
      onPaste={onPaste}
      onTouchStart={onTouchStart}
      ref={wrapRef}
      role="grid"
      tabIndex={0}
    >
      <table className={styles.grid}>
        <thead>
          <tr>
            <th className={styles.name} rowSpan={2}>
              Họ tên
            </th>
            {days.map((day) => {
              const iso = dayKey(month, day);
              return (
                <th
                  className={`${isWeekend(month, day) ? styles.wk : ""} ${holidays.has(iso) ? styles.hol : ""}`}
                  key={day}
                  title={holidays.get(iso)}
                >
                  {day + 1}
                </th>
              );
            })}
            <th className={styles.groupStart} colSpan={sumColumns.length}>
              Tổng (ngày)
            </th>
            <th className={styles.groupStart} colSpan={3}>
              Ngày phép
            </th>
            <th className={styles.groupStart} colSpan={3}>
              Giờ nghỉ bù
            </th>
            <th className={styles.groupStart} rowSpan={2}>
              Lý do, nơi nghỉ
            </th>
          </tr>
          <tr>
            {days.map((day) => (
              <th className={`${isWeekend(month, day) ? styles.wk : ""} ${holidays.has(dayKey(month, day)) ? styles.hol : ""}`} key={day}>
                {WEEKDAY_SHORT[dayOfWeek(month, day)]}
              </th>
            ))}
            {sumColumns.map((key, i) => (
              <th className={i === 0 ? styles.groupStart : ""} key={key}>
                {LEAVE_SUM_SHORT[key]}
              </th>
            ))}
            <th className={styles.groupStart} title="Còn lại đến hết tháng trước">Tồn</th>
            <th title="Đăng ký tháng này">ĐK</th>
            <th title="Còn lại đến hết tháng này">Còn</th>
            <th className={styles.groupStart} title="Còn lại đến hết tháng trước">Tồn</th>
            <th title="Đăng ký tháng này">ĐK</th>
            <th title="Còn lại đến hết tháng này">Còn</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <GridRow
              codeMap={codeMap}
              holidays={holidays}
              index={index}
              isMe={row.person.id === meId}
              key={row.person.id}
              month={month}
              onNote={onNote}
              row={row}
              sumColumns={sumColumns}
            />
          ))}
        </tbody>
      </table>
      <div aria-hidden="true" className={styles.fillHandle} ref={fillRef} title="Kéo để chép" />
      {editor && editorPos ? (
        <div className={styles.editor} style={{ left: editorPos.left, top: editorPos.top }}>
          <div aria-live="polite" className={styles.editorInput}>
            {editor.buffer}
          </div>
          <ul aria-label="Gợi ý mã" role="listbox">
            {normalizeCompound(editor.buffer) ? (
              <li aria-selected="true" role="option">
                <span className={codeChipClass(normalizeCompound(editor.buffer) as string, codeMap)}>
                  {normalizeCompound(editor.buffer)}
                </span>
                <span>Mã ghép trực thay</span>
                <span />
              </li>
            ) : suggestions.length ? (
              suggestions.map((code, i) => (
                <li
                  aria-selected={i === editor.highlight}
                  key={code.code}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    commit(code.code, "right");
                  }}
                  role="option"
                >
                  <CodeChip code={code.code} codes={codeMap} />
                  <span>{code.name}</span>
                  <span className="text-[var(--text-muted)]">{code.typingKey}</span>
                </li>
              ))
            ) : (
              <li aria-selected="false" role="option">
                Không có mã “{editor.buffer}”
              </li>
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
});
