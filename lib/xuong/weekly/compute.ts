/**
 * Số liệu báo cáo tuần (docs/06 mục 2, docs/07 mục 1). Hàm thuần: %, nhịp đều, ngày làm việc còn lại,
 * tồn lâu, tuổi tồn đọng, % KHMT, cần chú ý, câu kết luận; gộp 3 đội cho Tổng quan Xưởng.
 * Không lưu kết quả vào DB (quy tắc "không nhập tay, không lưu số còn lại").
 */
import { SCDX_RESULT_NOT_OK, SCDX_RESULTS_FOLLOW, type WeeklySectionKey } from "@/lib/xuong/weekly/template";
import type { WeeklyBddkGroupRow, WeeklyData, WeeklyInfo, WeeklyIssue, WeeklyRow, WeeklyStatus, WeeklyStored } from "@/lib/xuong/weekly/types";
import type { WeeklyTeamRef, XuongTeamCard } from "@/lib/xuong/weekly/view";
import {
  addDays,
  daysInMonthOf,
  isoWeekday,
  shiftWeek,
  weekFriday,
  weekMonth,
  type IsoWeek
} from "@/lib/xuong/weekly/week";

export const pctOf = (done: number, total: number): number => (total > 0 ? Math.round((done / total) * 1000) / 10 : 0);

export type Tone = "good" | "warn" | "crit" | "info";

export interface Pace {
  readonly tone: Tone;
  readonly label: string;
}

/** Nhịp đều = ngày chốt ÷ số ngày trong tháng × 100. */
export const expectedPace = (cutoff: string | null): number | null =>
  cutoff ? Math.round((Number(cutoff.slice(8, 10)) / daysInMonthOf(cutoff)) * 1000) / 10 : null;

/** ≥ nhịp đều: Đúng nhịp; thấp hơn ≤ 5 điểm: Chậm nhẹ; > 5 điểm: Chậm. */
export const paceOf = (pct: number, expected: number | null): Pace => {
  if (expected === null) return { tone: "info", label: "Chưa có ngày chốt" };
  if (pct >= expected) return { tone: "good", label: "Đúng nhịp" };
  return expected - pct <= 5 ? { tone: "warn", label: "Chậm nhẹ" } : { tone: "crit", label: "Chậm" };
};

/** Số ngày T2–T6 không phải lễ, từ sau ngày chốt đến hết tháng. */
export const workDaysLeft = (cutoff: string | null, holidays: ReadonlySet<string>): number | null => {
  if (!cutoff) return null;
  const end = `${cutoff.slice(0, 7)}-${String(daysInMonthOf(cutoff)).padStart(2, "0")}`;
  let n = 0;
  for (let d = addDays(cutoff, 1); d <= end; d = addDays(d, 1)) {
    if (isoWeekday(d) <= 5 && !holidays.has(d)) n++;
  }
  return n;
};

/** Tuổi tồn đọng chuyên ngành đến T6 tuần báo cáo: ≥ 2 năm "n năm", ≥ 60 ngày "n tháng", còn lại "n ngày". */
export const ageLabel = (from: string, week: IsoWeek): { readonly days: number; readonly label: string } | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return null;
  const days = Math.round((Date.parse(`${weekFriday(week)}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return { days, label: "chưa tới" };
  if (days >= 730) return { days, label: `${Math.floor(days / 365)} năm` };
  if (days >= 60) return { days, label: `${Math.floor(days / 30)} tháng` };
  return { days, label: `${days} ngày` };
};

const fmtVn = (value: number): string => String(value).replace(".", ",");
const nf = (value: number): string => value.toLocaleString("vi-VN");

export type RowChange = "moi" | "cap_nhat" | "khong_doi";

/** So với tuần trước theo ID: mới / đã cập nhật (tiến độ, tình hình, đã xử lý) / không đổi. */
export const rowChange = (row: WeeklyRow, prev: WeeklyRow | undefined): RowChange => {
  if (!prev) return "moi";
  const keys = ["status_note", "action_plan", "resolved", "result", "current_action", "condition", "accumulated"];
  if (row.pct !== prev.pct) return "cap_nhat";
  return keys.some((k) => (row.v[k] ?? "") !== (prev.v[k] ?? "")) ? "cap_nhat" : "khong_doi";
};

export interface AttentionItem {
  readonly tone: Tone;
  readonly label: string;
  readonly title: string;
  readonly detail: string;
  /** Neo trong trang: mục và ID dòng. */
  readonly section: WeeklySectionKey | "info";
  readonly rowId: string | null;
}

export interface TeamWeekInput {
  readonly week: IsoWeek;
  readonly data: WeeklyData;
  readonly issues: readonly WeeklyIssue[];
  readonly status: WeeklyStatus;
  /** Báo cáo các tuần trước của đội (dữ liệu đã gửi nếu có), mới nhất trước. */
  readonly history: readonly { readonly week: IsoWeek; readonly data: WeeklyData }[];
  readonly holidays: ReadonlySet<string>;
}

export interface TeamWeekView {
  readonly week: IsoWeek;
  readonly month: string;
  readonly bddk: {
    readonly kh: number;
    readonly th: number;
    readonly pct: number;
    readonly expected: number | null;
    readonly pace: Pace;
    readonly notDone: number;
    readonly workDaysLeft: number | null;
    readonly cutoff: string | null;
    readonly weekDone: number | null;
  };
  readonly scdx: {
    readonly total: number | null;
    readonly dat: number;
    readonly chuaDat: number;
    readonly theoDoi: number;
    readonly pct: number | null;
    readonly prevPct: number | null;
  };
  readonly notOk: readonly WeeklyRow[];
  readonly follow: readonly WeeklyRow[];
  readonly backlog: {
    readonly open: readonly WeeklyRow[];
    readonly old: readonly WeeklyRow[];
    readonly prevOpen: number | null;
    readonly byReason: readonly (readonly [string, number])[];
  };
  readonly specialtyOld: readonly WeeklyRow[];
  /** Có báo cáo tuần trước để so theo ID. */
  readonly hasPrev: boolean;
  readonly changes: Readonly<Record<RowChange, number>> & { readonly dropped: number };
  readonly rowChanges: Readonly<Record<string, RowChange>>;
  readonly year: {
    readonly months: readonly { readonly thang: string; readonly kh: number; readonly th: number; readonly pct: number }[];
    readonly kh: number;
    readonly th: number;
    readonly pct: number;
  };
  readonly weeksInMonth: readonly { readonly week: IsoWeek; readonly done: number; readonly cum: number; readonly pct: number }[];
  readonly scdxTrend: readonly { readonly week: IsoWeek; readonly total: number; readonly dat: number; readonly chuaDat: number; readonly theoDoi: number }[];
  readonly attention: readonly AttentionItem[];
  readonly headline: string;
  readonly subline: string;
  readonly blocking: number;
}

const isOpenBacklog = (row: WeeklyRow): boolean => row.v.resolved !== "x";
const isNotOk = (row: WeeklyRow): boolean => row.v.result === SCDX_RESULT_NOT_OK && (row.pct ?? 0) < 100;
const isFollow = (row: WeeklyRow): boolean =>
  (SCDX_RESULTS_FOLLOW as readonly string[]).includes(row.v.result ?? "") && (row.pct ?? 0) < 100;

/** Ưu tiên chênh lệch lũy kế cùng tháng. Nếu thiếu báo cáo tuần trước, dùng cột TH tuần của các tổ. */
const performedInWeek = (
  week: IsoWeek,
  cumulative: number,
  previous: number | null | undefined,
  groups?: readonly WeeklyBddkGroupRow[]
): number => {
  if (weekMonth(shiftWeek(week, -1)) !== weekMonth(week)) return cumulative;
  if (previous != null) return cumulative - previous;
  return groups?.length ? groups.reduce((n, g) => n + g.thTuan, 0) : cumulative;
};

/** Tồn lâu: tháng tồn đọng < tháng trước tháng báo cáo. */
export const isOldBacklog = (row: WeeklyRow, month: string): boolean => {
  const thang = row.v.month ?? "";
  if (!/^\d{4}-\d{2}$/.test(thang)) return false;
  const [y, m] = month.split("-").map(Number);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  return thang < prev;
};

const rowKey = (section: WeeklySectionKey, id: string): string => `${section}|${id.toLowerCase()}`;

const sectionKeysWithChange: readonly WeeklySectionKey[] = ["pm_backlog", "corrective", "adhoc", "targets", "projects", "specialty"];

export const computeTeamWeek = (input: TeamWeekInput): TeamWeekView => {
  const { week, data, history, holidays } = input;
  const info = data.info;
  const month = weekMonth(week);
  const kh = info.pmPlanned ?? 0;
  const th = info.pmDone ?? 0;
  const pct = pctOf(th, kh);
  const expected = expectedPace(info.cutoffDate);
  const pace = paceOf(pct, expected);
  const prevWeek = shiftWeek(week, -1);
  const prev = history.find((h) => h.week === prevWeek) ?? null;
  const weekDone = info.pmDone === null ? null : performedInWeek(week, th, prev?.data.info.pmDone, data.bddkGroups);

  const s = data.sections;
  const notOk = s.corrective.filter(isNotOk);
  const follow = s.corrective.filter(isFollow);
  const open = s.pm_backlog.filter(isOpenBacklog);
  const old = open.filter((row) => isOldBacklog(row, month));
  const prevOpen = prev ? prev.data.sections.pm_backlog.filter(isOpenBacklog).length : null;
  const reasons = new Map<string, number>();
  for (const row of open) reasons.set(row.v.reason || "Khác", (reasons.get(row.v.reason || "Khác") ?? 0) + 1);
  const byReason = [...reasons.entries()].sort((a, b) => b[1] - a[1]);

  const specialtyOld = s.specialty.filter((row) => (row.pct ?? 0) < 100 && (ageLabel(row.v.date ?? "", week)?.days ?? 0) >= 365);

  const scdxPct = info.cmTotal ? pctOf(info.cmPassed ?? 0, info.cmTotal) : null;
  const prevPct = prev?.data.info.cmTotal ? pctOf(prev.data.info.cmPassed ?? 0, prev.data.info.cmTotal) : null;

  // So với tuần trước theo ID
  const prevRows = new Map<string, WeeklyRow>();
  if (prev) for (const key of sectionKeysWithChange) for (const row of prev.data.sections[key]) prevRows.set(rowKey(key, row.id), row);
  const changes = { moi: 0, cap_nhat: 0, khong_doi: 0, dropped: 0 };
  const rowChanges: Record<string, RowChange> = {};
  const currentKeys = new Set<string>();
  for (const key of sectionKeysWithChange) {
    for (const row of s[key]) {
      const k = rowKey(key, row.id);
      currentKeys.add(k);
      const change = prev ? rowChange(row, prevRows.get(k)) : "moi";
      rowChanges[k] = change;
      if (prev) changes[change]++;
    }
  }
  if (prev) for (const k of prevRows.keys()) if (!currentKeys.has(k)) changes.dropped++;

  // Lũy kế năm: tháng đã chốt từ tab 2_LuyKeNam, tháng hiện tại lấy từ mục 1.
  const year = month.slice(0, 4);
  const monthMap = new Map<string, { kh: number; th: number }>();
  for (const row of data.year) {
    if (row.month.startsWith(year) && row.month < month && (row.planned !== null || row.done !== null)) {
      monthMap.set(row.month, { kh: row.planned ?? 0, th: row.done ?? 0 });
    }
  }
  if (info.pmPlanned !== null) monthMap.set(month, { kh, th });
  const months = [...monthMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([thang, v]) => ({ thang, kh: v.kh, th: v.th, pct: pctOf(v.th, v.kh) }));
  const yKh = months.reduce((a, m) => a + m.kh, 0);
  const yTh = months.reduce((a, m) => a + m.th, 0);

  // Theo tuần trong tháng và SCĐX 6 tuần (từ lịch sử + tuần này)
  const series = [{ week, data }, ...history].filter((h, i, arr) => arr.findIndex((x) => x.week === h.week) === i);
  const weeksInMonth: { week: IsoWeek; done: number; cum: number; pct: number }[] = [];
  for (let k = -5; k <= 0; k++) {
    const w = shiftWeek(week, k);
    if (weekMonth(w) !== month) continue;
    const item = series.find((h) => h.week === w);
    if (!item || item.data.info.pmDone === null) continue;
    const before = series.find((h) => h.week === shiftWeek(w, -1));
    const cum = item.data.info.pmDone;
    const done = performedInWeek(w, cum, before?.data.info.pmDone, item.data.bddkGroups);
    weeksInMonth.push({ week: w, done, cum, pct: pctOf(cum, kh) });
  }
  const scdxTrend: { week: IsoWeek; total: number; dat: number; chuaDat: number; theoDoi: number }[] = [];
  for (let k = -5; k <= 0; k++) {
    const w = shiftWeek(week, k);
    const item = series.find((h) => h.week === w);
    if (!item || item.data.info.cmTotal === null) continue;
    const i = item.data.info;
    scdxTrend.push({ week: w, total: i.cmTotal ?? 0, dat: i.cmPassed ?? 0, chuaDat: i.cmFailed ?? 0, theoDoi: i.cmMonitoring ?? 0 });
  }

  // Cần chú ý (docs/06 mục 3)
  const attention: AttentionItem[] = [];
  const editable = input.status === "draft" || input.status === "returned";
  if (editable) {
    for (const issue of input.issues.filter((i) => i.level === "error" && i.tab === "0_ThongTin")) {
      attention.push({ tone: "crit", label: "Thiếu số liệu", title: issue.msg, detail: "Chặn gửi báo cáo", section: "info", rowId: null });
    }
  }
  for (const row of notOk) {
    attention.push({
      tone: "crit",
      label: "Chưa đạt",
      title: [row.v.item_tag, row.v.content].filter(Boolean).join(" · "),
      detail: row.v.status_note ?? "",
      section: "corrective",
      rowId: row.id
    });
  }
  for (const row of old.slice(0, 3)) {
    attention.push({
      tone: "warn",
      label: "Tồn lâu",
      title: `Tháng ${row.v.month.slice(5)}/${row.v.month.slice(0, 4)} · ${row.v.wo_tag}`,
      detail: row.v.reason ?? "",
      section: "pm_backlog",
      rowId: row.id
    });
  }
  if (old.length > 3) {
    attention.push({ tone: "warn", label: "Tồn lâu", title: `và ${old.length - 3} mục tồn đọng khác quá 1 tháng`, detail: "Xem mục 3", section: "pm_backlog", rowId: old[3].id });
  }
  for (const row of specialtyOld) {
    attention.push({
      tone: "warn",
      label: "Tồn rất lâu",
      title: row.v.equipment,
      detail: `${row.v.condition ?? ""} · ${ageLabel(row.v.date, week)?.label ?? ""}`.replace(/^ · /, ""),
      section: "specialty",
      rowId: row.id
    });
  }
  if (info.proposalToWorkshop && info.proposal) {
    attention.push({ tone: "info", label: "Đề xuất", title: info.proposal, detail: "Đưa lên báo cáo Xưởng", section: "info", rowId: null });
  }

  const m = Number(month.slice(5));
  const headline =
    info.pmPlanned === null
      ? `BDĐK tháng ${m}: chưa có số`
      : expected === null
        ? `BDĐK tháng ${m}: ${nf(th)}/${nf(kh)} WO (${fmtVn(pct)}%) · chưa nhập ngày chốt`
        : pct >= expected
          ? `BDĐK tháng ${m} đạt ${fmtVn(pct)}%, đúng nhịp (${fmtVn(expected)}%)`
          : `BDĐK tháng ${m} đạt ${fmtVn(pct)}%, chậm ${fmtVn(Math.round((expected - pct) * 10) / 10)} điểm so với nhịp đều (${fmtVn(expected)}%)`;
  const subline = [
    info.cmFailed ? `${info.cmFailed} SCĐX chưa đạt` : "Không có SCĐX chưa đạt",
    `${open.length} mục tồn đọng BDĐK${old.length ? ` (${old.length} quá 1 tháng)` : ""}`,
    specialtyOld.length ? `${specialtyOld.length} tồn đọng chuyên ngành ≥ 1 năm` : ""
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    week,
    month,
    bddk: {
      kh,
      th,
      pct,
      expected,
      pace,
      notDone: Math.max(0, kh - th),
      workDaysLeft: workDaysLeft(info.cutoffDate, holidays),
      cutoff: info.cutoffDate,
      weekDone
    },
    scdx: {
      total: info.cmTotal,
      dat: info.cmPassed ?? 0,
      chuaDat: info.cmFailed ?? 0,
      theoDoi: info.cmMonitoring ?? 0,
      pct: scdxPct,
      prevPct
    },
    notOk,
    follow,
    backlog: { open, old, prevOpen, byReason },
    specialtyOld,
    hasPrev: prev !== null,
    changes,
    rowChanges,
    year: { months, kh: yKh, th: yTh, pct: pctOf(yTh, yKh) },
    weeksInMonth,
    scdxTrend,
    attention,
    headline,
    subline,
    blocking: input.issues.filter((i) => i.level === "error").length
  };
};

export const rowChangeOf = (view: TeamWeekView, section: WeeklySectionKey, id: string): RowChange | undefined =>
  view.hasPrev ? view.rowChanges[rowKey(section, id)] : undefined;

// ---------- Tổng quan Xưởng (docs/07 mục 1–2) ----------
export interface XuongTeamInput {
  readonly unitId: string;
  readonly name: string;
  readonly status: WeeklyStatus | null;
  readonly sentAt: string | null;
  readonly lateMinutes: number | null;
  /** Đã tính sẵn (null = tuần này chưa có báo cáo). */
  readonly view: TeamWeekView | null;
  readonly data: WeeklyData | null;
}

export interface ScdxYear {
  readonly months: readonly { readonly thang: string; readonly total: number; readonly dat: number; readonly pct: number | null }[];
  readonly total: number;
  readonly dat: number;
  readonly pct: number | null;
  /** Tổng lượt chưa đạt/chưa hoàn tất theo báo cáo tuần, không cộng số chuyển tiếp lần nữa. */
  readonly outstanding: number;
  readonly reportedWeeks: number;
}

export interface XuongWeekView {
  /** Có từ bản báo cáo gửi GĐNM. Các bản chốt cũ giữ nguyên dữ liệu đã duyệt. */
  readonly workDaysLeft?: number | null;
  readonly scdxYear?: ScdxYear;
  readonly nextWeek?: readonly { readonly unitId: string; readonly row: WeeklyRow }[];
  readonly week: IsoWeek;
  readonly month: string;
  readonly counted: readonly string[];
  readonly missing: readonly string[];
  readonly bddk: { readonly kh: number; readonly th: number; readonly pct: number; readonly expected: number | null; readonly pace: Pace; readonly notDone: number; readonly cutoffs: readonly { readonly unitId: string; readonly cutoff: string | null }[] };
  readonly scdx: { readonly carry?: number; readonly total: number; readonly dat: number; readonly chuaDat: number; readonly theoDoi: number; readonly pct: number | null };
  readonly backlog: { readonly total: number; readonly old: number; readonly byReason: readonly (readonly [string, number])[]; readonly sentence: string };
  readonly notOk: readonly { readonly unitId: string; readonly row: WeeklyRow }[];
  readonly toXuong: readonly {
    readonly unitId: string;
    readonly kind: "project" | "proposal";
    readonly title: string;
    readonly detail: string;
    readonly pct: number | null;
    readonly rowId: string | null;
    readonly photoLink?: string;
    readonly content?: string;
    readonly milestone?: string;
  }[];
  readonly weeksInMonth: readonly { readonly week: IsoWeek; readonly done: number; readonly cum: number }[];
  readonly year: { readonly months: readonly { readonly thang: string; readonly kh: number; readonly th: number; readonly pct: number }[]; readonly kh: number; readonly th: number; readonly pct: number };
  readonly scdxTrend: readonly { readonly week: IsoWeek; readonly total: number; readonly dat: number }[];
  readonly attention: readonly (AttentionItem & { readonly unitId: string | null })[];
  readonly headline: string;
  readonly subline: string;
}

/** Lưu cả thẻ trạng thái đội để lần xem lại không lấy số mới từ sổ đang sửa. */
export interface XuongSnapshot {
  readonly view: XuongWeekView;
  readonly teams?: readonly XuongTeamCard[];
}

export interface WorkshopSource {
  readonly unitId: string;
  readonly status: WeeklyStatus;
  readonly sentAt: string | null;
  readonly lateMinutes: number | null;
  readonly stored: WeeklyStored | null;
}

export const composeXuongSnapshot = (
  week: IsoWeek,
  teams: readonly WeeklyTeamRef[],
  reports: readonly WorkshopSource[],
  history: readonly SentWeekNumbers[],
  holidays: ReadonlySet<string>
): XuongSnapshot => {
  const inputs = teams.map((team) => {
    const report = reports.find((r) => r.unitId === team.id && COUNTED.includes(r.status));
    const stored = report?.stored;
    const view = report && stored
      ? computeTeamWeek({ week, data: stored.data, issues: stored.issues, status: report.status, history: [], holidays })
      : null;
    return {
      unitId: team.id,
      name: team.name,
      status: report?.status ?? null,
      sentAt: report?.sentAt ?? null,
      lateMinutes: report?.lateMinutes ?? null,
      view,
      data: stored?.data ?? null
    };
  });
  const cards = inputs.map((t) => ({
    unitId: t.unitId,
    name: t.name,
    status: t.status,
    sentAt: t.sentAt,
    lateMinutes: t.lateMinutes,
    bddkPct: t.view && t.data?.info.pmPlanned !== null ? t.view.bddk.pct : null,
    paceLabel: t.view?.bddk.pace.label ?? null,
    paceTone: t.view?.bddk.pace.tone ?? null,
    scdxPct: t.view?.scdx.pct ?? null,
    notOk: t.view?.scdx.chuaDat ?? 0,
    backlog: t.view?.backlog.open.length ?? 0,
    cutoff: t.view?.bddk.cutoff ?? null
  }));
  return { view: computeXuongWeek(week, inputs, history), teams: cards };
};

/** Bản chốt cũ chỉ lưu view. Không ghép số liệu đội hiện tại vào báo cáo đã duyệt. */
export const snapshotTeams = (snapshot: XuongSnapshot, teams: readonly WeeklyTeamRef[]): readonly XuongTeamCard[] =>
  snapshot.teams ?? teams.map((team) => ({
    unitId: team.id,
    name: team.name,
    status: snapshot.view.counted.includes(team.id) ? "pending" : null,
    sentAt: null,
    lateMinutes: null,
    bddkPct: null,
    paceLabel: null,
    paceTone: null,
    scdxPct: null,
    notOk: snapshot.view.notOk.filter((x) => x.unitId === team.id).length,
    backlog: 0,
    cutoff: snapshot.view.bddk.cutoffs.find((x) => x.unitId === team.id)?.cutoff ?? null
  }));

const COUNTED: readonly (WeeklyStatus | null)[] = ["pending", "approved"];

/** Câu mục 3 tự sinh: "Còn N mục BDĐK tồn đọng, trong đó: a mục chờ vật tư, …". */
export const backlogSentence = (total: number, byReason: readonly (readonly [string, number])[]): string =>
  total === 0
    ? "Không còn mục BDĐK tồn đọng."
    : `Còn ${total} mục BDĐK tồn đọng, trong đó: ${byReason.map(([r, n]) => `${n} mục ${r.charAt(0).toLowerCase()}${r.slice(1)}`).join("; ")}.`;

/** Lịch sử chỉ cần phần số liệu. Không tải lại ảnh, thông tin nhân sự hoặc nhật ký cả năm. */
export interface SentWeekNumbers {
  readonly unitId: string;
  readonly week: IsoWeek;
  readonly info: Pick<WeeklyInfo, "pmDone" | "cmTotal" | "cmPassed">;
  readonly groups?: readonly WeeklyBddkGroupRow[];
}

const scdxYearOf = (year: string, trend: XuongWeekView["scdxTrend"]): ScdxYear => {
  const monthly = new Map<string, { total: number; dat: number }>();
  let reportedWeeks = 0;
  let total = 0;
  let dat = 0;
  for (const w of trend) {
    const thang = weekMonth(w.week);
    if (!thang.startsWith(year)) continue;
    const prev = monthly.get(thang);
    monthly.set(thang, { total: (prev?.total ?? 0) + w.total, dat: (prev?.dat ?? 0) + w.dat });
    reportedWeeks++;
    total += w.total;
    dat += w.dat;
  }
  return {
    months: [...monthly].map(([thang, x]) => ({ thang, ...x, pct: x.total ? pctOf(x.dat, x.total) : null })),
    total,
    dat,
    pct: total ? pctOf(dat, total) : null,
    outstanding: total - dat,
    reportedWeeks
  };
};

export const computeXuongWeek = (
  week: IsoWeek,
  teams: readonly XuongTeamInput[],
  history?: readonly SentWeekNumbers[]
): XuongWeekView => {
  const month = weekMonth(week);
  const counted = teams.filter((t) => COUNTED.includes(t.status) && t.view && t.data);
  const missing = teams.filter((t) => !counted.includes(t)).map((t) => t.name);
  const sum = (f: (t: XuongTeamInput) => number): number => counted.reduce((a, t) => a + f(t), 0);
  const kh = sum((t) => t.view!.bddk.kh);
  const th = sum((t) => t.view!.bddk.th);
  const pct = pctOf(th, kh);
  const cutoffs = counted.map((t) => ({ unitId: t.unitId, cutoff: t.view!.bddk.cutoff }));
  const known = cutoffs.map((c) => c.cutoff).filter((c): c is string => Boolean(c)).sort();
  // Nhịp đều Xưởng theo ngày chốt sớm nhất (in kèm ngày chốt từng đội).
  const expected = expectedPace(known[0] ?? null);
  const scTotal = sum((t) => t.view!.scdx.total ?? 0);
  const scDat = sum((t) => t.view!.scdx.dat);
  const scFailed = sum((t) => t.view!.scdx.chuaDat);
  const daysLeft = counted.find((t) => t.view!.bddk.cutoff === known[0])?.view?.bddk.workDaysLeft ?? null;

  const reasons = new Map<string, number>();
  for (const t of counted) for (const [r, n] of t.view!.backlog.byReason) reasons.set(r, (reasons.get(r) ?? 0) + n);
  const byReason = [...reasons.entries()].sort((a, b) => b[1] - a[1]);
  const backlogTotal = sum((t) => t.view!.backlog.open.length);

  const notOk = counted.flatMap((t) => t.view!.notOk.map((row) => ({ unitId: t.unitId, row })));
  const toXuong = counted.flatMap((t) => [
    ...t.data!.sections.projects
      .filter((row) => row.v.to_workshop === "x")
      .map((row) => ({
        unitId: t.unitId,
        kind: "project" as const,
        title: row.v.title,
        detail: row.v.status_note ?? "",
        content: row.v.content ?? "",
        milestone: row.v.milestone ?? "",
        photoLink: row.v.photo_link ?? "",
        pct: row.pct,
        rowId: row.id
      })),
    ...(t.data!.info.proposalToWorkshop && t.data!.info.proposal
      ? [{ unitId: t.unitId, kind: "proposal" as const, title: t.data!.info.proposal, detail: "Đề xuất của đội", pct: null, rowId: null }]
      : [])
  ]);

  const nextWeek = counted.flatMap((t) => t.data!.sections.next_week.map((row) => ({ unitId: t.unitId, row })));
  const monthMap = new Map<string, { kh: number; th: number }>();
  for (const t of counted) {
    for (const m of t.view!.year.months) {
      const cur = monthMap.get(m.thang) ?? { kh: 0, th: 0 };
      monthMap.set(m.thang, { kh: cur.kh + m.kh, th: cur.th + m.th });
    }
  }
  const months = [...monthMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([thang, v]) => ({ thang, ...v, pct: pctOf(v.th, v.kh) }));
  const weekMap = new Map<IsoWeek, { done: number; cum: number }>();
  const trendMap = new Map<IsoWeek, { total: number; dat: number }>();
  const addBddk = (w: IsoWeek, done: number, cum: number) => {
    const cur = weekMap.get(w);
    weekMap.set(w, { done: (cur?.done ?? 0) + done, cum: (cur?.cum ?? 0) + cum });
  };
  const addScdx = (w: IsoWeek, total: number, dat: number) => {
    const cur = trendMap.get(w);
    trendMap.set(w, { total: (cur?.total ?? 0) + total, dat: (cur?.dat ?? 0) + dat });
  };
  if (history) {
    // Lũy kế gồm cả tuần đã gửi của đội chưa nộp kỳ hiện tại. Không loại mất các tuần đó.
    const entries = [
      ...history.filter((h) => h.week < week),
      ...counted.map((t) => ({ unitId: t.unitId, week, info: t.data!.info, groups: t.data!.bddkGroups }))
    ];
    const cumByTeamWeek = new Map(entries.map((x) => [x.unitId + x.week, x.info.pmDone]));
    for (const x of entries) {
      const { pmDone, cmTotal, cmPassed } = x.info;
      if (cmTotal != null) addScdx(x.week, cmTotal, cmPassed ?? 0);
      if (pmDone == null || weekMonth(x.week) !== month) continue;
      const prev = shiftWeek(x.week, -1);
      const done = performedInWeek(x.week, pmDone, cumByTeamWeek.get(x.unitId + prev), x.groups);
      addBddk(x.week, done, pmDone);
    }
  } else {
    for (const t of counted) {
      for (const w of t.view!.weeksInMonth) addBddk(w.week, w.done, w.cum);
      for (const w of t.view!.scdxTrend) if (w.week <= week) addScdx(w.week, w.total, w.dat);
    }
  }
  const trend = [...trendMap].sort(([a], [b]) => a.localeCompare(b)).map(([w, v]) => ({ week: w, ...v }));
  const trendStart = shiftWeek(week, -5);

  const attention: (AttentionItem & { unitId: string | null })[] = [];
  for (const t of teams.filter((x) => !counted.includes(x))) {
    attention.push({ tone: "crit", label: "Chưa gửi", title: t.name, detail: t.status ? "Đội đang soạn hoặc bị trả lại" : "Chưa có báo cáo tuần này", section: "info", rowId: null, unitId: t.unitId });
  }
  for (const item of notOk) {
    attention.push({ tone: "crit", label: "Chưa đạt", title: [item.row.v.item_tag, item.row.v.content].filter(Boolean).join(" · "), detail: item.row.v.status_note ?? "", section: "corrective", rowId: item.row.id, unitId: item.unitId });
  }
  const oldRows = counted.flatMap((t) => t.view!.backlog.old.map((row) => ({ unitId: t.unitId, row })));
  for (const item of oldRows.slice(0, 3)) {
    attention.push({ tone: "warn", label: "Tồn lâu", title: `Tháng ${item.row.v.month.slice(5)}/${item.row.v.month.slice(0, 4)} · ${item.row.v.wo_tag}`, detail: item.row.v.reason ?? "", section: "pm_backlog", rowId: item.row.id, unitId: item.unitId });
  }
  if (oldRows.length > 3) {
    attention.push({ tone: "warn", label: "Tồn lâu", title: `và ${oldRows.length - 3} mục tồn đọng khác quá 1 tháng`, detail: "Xem báo cáo đội", section: "pm_backlog", rowId: null, unitId: null });
  }
  for (const item of toXuong.filter((x) => x.kind === "proposal")) {
    attention.push({ tone: "info", label: "Đề xuất", title: item.title, detail: "Lên Xưởng", section: "info", rowId: null, unitId: item.unitId });
  }

  const m = Number(month.slice(5));
  const headline = !counted.length
    ? `Tuần này chưa có đội nào gửi báo cáo`
    : expected === null
      ? `BDĐK Xưởng tháng ${m} đạt ${fmtVn(pct)}% (${nf(th)}/${nf(kh)} WO)`
      : `BDĐK Xưởng tháng ${m} đạt ${fmtVn(pct)}%, ${pct >= expected ? "đúng nhịp" : `chậm ${fmtVn(Math.round((expected - pct) * 10) / 10)} điểm so với nhịp đều`} (${fmtVn(expected)}%)`;
  const subline = [
    `${counted.length}/${teams.length} đội đã gửi`,
    scFailed ? `${scFailed} SCĐX chưa đạt` : "Không có SCĐX chưa đạt",
    `${backlogTotal} mục tồn đọng${oldRows.length ? ` (${oldRows.length} quá 1 tháng)` : ""}`
  ].join(" · ");

  return {
    week,
    month,
    counted: counted.map((t) => t.unitId),
    missing,
    bddk: { kh, th, pct, expected, pace: paceOf(pct, expected), notDone: Math.max(0, kh - th), cutoffs },
    workDaysLeft: daysLeft,
    scdx: {
      total: scTotal,
      dat: scDat,
      chuaDat: scFailed,
      theoDoi: sum((t) => t.view!.scdx.theoDoi),
      carry: sum((t) => t.data!.info.cmCarry ?? 0),
      pct: scTotal ? pctOf(scDat, scTotal) : null
    },
    scdxYear: scdxYearOf(month.slice(0, 4), trend),
    nextWeek,
    backlog: { total: backlogTotal, old: oldRows.length, byReason, sentence: backlogSentence(backlogTotal, byReason) },
    notOk,
    toXuong,
    weeksInMonth: [...weekMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([w, v]) => ({ week: w, ...v })),
    year: { months, kh: months.reduce((a, x) => a + x.kh, 0), th: months.reduce((a, x) => a + x.th, 0), pct: pctOf(months.reduce((a, x) => a + x.th, 0), months.reduce((a, x) => a + x.kh, 0)) },
    scdxTrend: trend.filter((w) => w.week >= trendStart),
    attention,
    headline,
    subline
  };
};
