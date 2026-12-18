/**
 * Logic Sổ công việc sống (Hướng 1): ánh xạ cv_tasks ↔ WeeklyData (khóa tiếng Anh theo docs/13),
 * cộng BDĐK theo Tổ chuyên môn, kiểm số liệu tối thiểu, và dán nhanh nhiều dòng từ Excel/Zalo.
 */
import { khmtPercent } from "@/lib/xuong/weekly/parse";
import type { WeeklySectionKey } from "@/lib/xuong/weekly/template";
import type {
  WeeklyBddkGroupDef,
  WeeklyBddkGroupRow,
  WeeklyData,
  WeeklyInfo,
  WeeklyIssue,
  WeeklyLeaveSummaryItem,
  WeeklyMonthRow,
  WeeklyRow,
  WeeklySections,
  WeeklyTaskKind,
  WeeklyTaskRecord
} from "@/lib/xuong/weekly/types";
import { weekMonth, type IsoWeek } from "@/lib/xuong/weekly/week";

export type WeeklyBookSectionKey = Exclude<WeeklySectionKey, "pm_monthly">;

export const SECTION_TO_KIND: Readonly<Record<WeeklyBookSectionKey, WeeklyTaskKind>> = {
  pm_backlog: "bddk_ton",
  corrective: "scdx",
  adhoc: "phat_sinh",
  other: "khac",
  targets: "khmt",
  projects: "du_an",
  specialty: "chuyen_nganh",
  next_week: "tuan_toi"
};

export const KIND_TO_SECTION: Readonly<Record<WeeklyTaskKind, WeeklyBookSectionKey>> = {
  bddk_ton: "pm_backlog",
  scdx: "corrective",
  phat_sinh: "adhoc",
  khac: "other",
  khmt: "targets",
  du_an: "projects",
  chuyen_nganh: "specialty",
  tuan_toi: "next_week"
};

export const DEFAULT_BDDK_GROUPS: Readonly<Record<string, readonly WeeklyBddkGroupDef[]>> = {
  tbdl: [
    { code: "BEN-TT", name: "Bảo dưỡng thiết bị Nhiệt độ - Độ rung" },
    { code: "HCSC", name: "Bảo dưỡng thiết bị tổ HC-SC" },
    { code: "MALL", name: "Bảo dưỡng thiết bị Mức - Áp - Lưu lượng" },
    { code: "NPK", name: "Bảo dưỡng thiết bị NPK" }
  ],
  tbch: [
    { code: "DB-XH", name: "Bảo dưỡng thiết bị Sản phẩm" },
    { code: "VAN-JB", name: "Bảo dưỡng thiết bị Van - JB" },
    { code: "PT", name: "Bảo dưỡng thiết bị Phân tích" },
    { code: "NPK", name: "Bảo dưỡng thiết bị xưởng NPK" }
  ],
  tbhtdk: [
    { code: "DCS-ESD-PLC", name: "Hệ thống DCS / ESD / PLC" },
    { code: "FG-PCCC", name: "Hệ thống F&G / PCCC" },
    { code: "MANG-KHAC", name: "Hệ thống Mạng / Khác" }
  ],
  tructa: [{ code: "TCDK", name: "Công tác trực ca điều khiển" }]
};

/** Chuẩn hóa bảng tổ chuyên môn BDĐK từ cấu hình + số liệu đã lưu. */
export const mergeBddkGroups = (
  defs: readonly WeeklyBddkGroupDef[],
  saved: readonly WeeklyBddkGroupRow[] | null | undefined
): WeeklyBddkGroupRow[] => {
  const byCode = new Map((saved ?? []).map((g) => [g.code, g]));
  const result = defs.map((def) => {
    const hit = byCode.get(def.code);
    byCode.delete(def.code);
    return {
      code: def.code,
      name: hit?.name || def.name,
      kh: Math.max(0, Math.round(Number(hit?.kh ?? 0) || 0)),
      thTuan: Math.max(0, Math.round(Number(hit?.thTuan ?? 0) || 0)),
      thThang: Math.max(0, Math.round(Number(hit?.thThang ?? 0) || 0)),
      lyDo: hit?.lyDo ?? "",
      ghiChu: hit?.ghiChu ?? ""
    };
  });
  for (const extra of byCode.values()) {
    result.push({
      code: extra.code,
      name: extra.name,
      kh: Math.max(0, Math.round(Number(extra.kh) || 0)),
      thTuan: Math.max(0, Math.round(Number(extra.thTuan) || 0)),
      thThang: Math.max(0, Math.round(Number(extra.thThang) || 0)),
      lyDo: extra.lyDo ?? "",
      ghiChu: extra.ghiChu ?? ""
    });
  }
  return result;
};

/** Tổng KH/TH của đội = tổng các Tổ chuyên môn (không nhập tay). */
export const sumBddkGroups = (
  groups: readonly WeeklyBddkGroupRow[]
): { readonly kh: number; readonly th: number; readonly thTuan: number } =>
  groups.reduce(
    (acc, g) => ({ kh: acc.kh + g.kh, th: acc.th + g.thThang, thTuan: acc.thTuan + g.thTuan }),
    { kh: 0, th: 0, thTuan: 0 }
  );

/** Sinh tiêu đề hiển thị từ detail (khóa tiếng Anh) theo từng loại việc. */
export const deriveTaskTitle = (kind: WeeklyTaskKind, detail: Readonly<Record<string, string>>, fallback = ""): string => {
  const pick = (...keys: string[]): string => keys.map((k) => (detail[k] ?? "").trim()).filter(Boolean).join(" · ");
  const text = (() => {
    switch (kind) {
      case "bddk_ton":
        return pick("wo_tag", "reason");
      case "scdx":
        return pick("item_tag", "content");
      case "phat_sinh":
        return pick("item", "content");
      case "khac":
        return pick("category", "content");
      case "khmt":
        return pick("item", "requirement");
      case "du_an":
        return pick("title", "category");
      case "chuyen_nganh":
        return pick("equipment", "condition");
      case "tuan_toi":
        return pick("content");
    }
  })();
  return (text || fallback).slice(0, 240);
};

/** Chuyển một dòng cv_tasks sang WeeklyRow (khóa tiếng Anh) để tái sử dụng toàn bộ computeTeamWeek/Dashboard. */
export const taskToWeeklyRow = (task: WeeklyTaskRecord, index: number): WeeklyRow => {
  const v: Record<string, string> = { ...task.detail };
  const owner = task.assigneeText.trim() || task.assigneeId || v.owner || "";
  if (owner) v.owner = owner;
  if (task.kind === "bddk_ton") {
    v.resolved = task.closed || task.state === "xong" ? "x" : "";
  } else if (task.kind === "du_an") {
    v.to_workshop = task.reportToXuong ? "x" : "";
    v.status_note = task.statusText;
  } else if (task.kind === "chuyen_nganh") {
    v.current_action = task.statusText || v.current_action || "";
  } else if (task.kind === "tuan_toi") {
    v.repeat = task.repeatWeekly ? "x" : "";
  } else {
    v.status_note = task.statusText;
  }

  let pct: number | null = null;
  if (task.kind === "khmt") {
    pct = khmtPercent(v) ?? (v.recurring === "x" || !v.progress ? null : task.progress);
  } else if (task.kind !== "bddk_ton" && task.kind !== "tuan_toi") {
    pct = task.progress;
    v.progress = String(task.progress);
  }

  return {
    id: task.id,
    row: index + 1,
    v,
    pct,
    confirmedWeek: task.lastConfirmedWeek
  };
};

/**
 * Xác định việc có hiển thị trong tuần báo cáo không:
 * - Đang mở (state = 'mo'): luôn hiện.
 * - Đã xong (state = 'xong'): chỉ hiện nếu đóng SAU mốc chốt tuần trước (hiện 1 tuần rồi vào Sổ lịch sử năm).
 * - Đã hủy (state = 'huy'): không hiện.
 */
export const isTaskVisibleInWeek = (task: WeeklyTaskRecord, prevSentAt: string | null): boolean => {
  if (task.state === "huy") return false;
  if (task.state === "mo") return true;
  if (!task.doneAt) return true;
  if (!prevSentAt) return true;
  return task.doneAt >= prevSentAt;
};

/** Kiểm tra tối thiểu khi chốt gửi Quản đốc: chỉ chặn thiếu số liệu cốt lõi, KHÔNG chặn tên tổ/ngày chữ. */
export const validateBookInfo = (info: WeeklyInfo): WeeklyIssue[] => {
  const issues: WeeklyIssue[] = [];
  const err = (col: string, msg: string): void => {
    issues.push({ level: "error", tab: "0_ThongTin", row: null, col, msg });
  };
  if (!info.cutoffDate) err("ngay_chot", "Chưa chọn ngày chốt số BDĐK");
  if (info.pmPlanned === null) err("bddk_ke_hoach", "Chưa nhập KH BDĐK tháng");
  if (info.pmDone === null) err("bddk_thuc_hien", "Chưa nhập TH BDĐK lũy kế tháng");
  if (info.pmPlanned !== null && info.pmDone !== null && info.pmDone > info.pmPlanned) {
    err("bddk_thuc_hien", "Thực hiện BDĐK lớn hơn kế hoạch tháng");
  }
  if (info.pmWeekDone !== undefined && info.pmWeekDone === null) err("bddk_tuan", "Chưa nhập TH BDĐK tuần này");
  if (info.pmWeekDone != null && info.pmDone != null && info.pmWeekDone > info.pmDone) err("bddk_tuan", "TH tuần lớn hơn TH lũy kế tháng");
  const { cmTotal: t, cmPassed: d, cmFailed: cd, cmMonitoring: td } = info;
  if (t !== null && d !== null && cd !== null && td !== null && d + cd + td !== t) {
    err("scdx_tong", `SCĐX: đạt ${d} + chưa đạt ${cd} + theo dõi ${td} ≠ tổng ${t}`);
  }
  return issues;
};

/** Chuyển bảng Tổ chuyên môn BDĐK thành các dòng section pm_monthly để hiển thị đầy đủ ở chế độ Chi tiết. */
const bddkGroupsToRows = (groups: readonly WeeklyBddkGroupRow[], week: IsoWeek | null): WeeklyRow[] => {
  const month = week ? weekMonth(week) : "";
  return groups.map((g, idx) => ({
    id: `bd-${g.code}`,
    row: idx + 1,
    v: {
      month,
      work_group: g.name,
      crew: g.code,
      planned: String(g.kh),
      done: String(g.thThang),
      week_done: String(g.thTuan),
      reason: [g.lyDo, g.ghiChu].filter(Boolean).join(" · ")
    },
    pct: g.kh > 0 ? Math.round((g.thThang / g.kh) * 1000) / 10 : null
  }));
};

/** Gộp Sổ sống + số liệu tuần + lũy kế năm + nghỉ phép tuần tới → WeeklyData chuẩn. */
export const buildWeeklyDataFromBook = (params: {
  readonly info: WeeklyInfo;
  readonly bddkGroups: readonly WeeklyBddkGroupRow[];
  readonly year: readonly WeeklyMonthRow[];
  readonly tasks: readonly WeeklyTaskRecord[];
  readonly prevSentAt: string | null;
  readonly nextWeekLeaves: readonly WeeklyLeaveSummaryItem[];
}): { readonly data: WeeklyData; readonly issues: readonly WeeklyIssue[] } => {
  const buckets: Record<WeeklySectionKey, WeeklyRow[]> = {
    pm_monthly: "pmWeekDone" in params.info ? [{
      id: "bd-total", row: 1, pct: params.info.pmPlanned ? Math.round((params.info.pmDone ?? 0) / params.info.pmPlanned * 1000) / 10 : null,
      v: { month: params.info.week ? weekMonth(params.info.week) : "", work_group: "Tổng đội", crew: "", planned: String(params.info.pmPlanned ?? ""), done: String(params.info.pmDone ?? ""), week_done: String(params.info.pmWeekDone ?? ""), reason: params.info.pmNote ?? "" }
    }] : bddkGroupsToRows(params.bddkGroups, params.info.week),
    pm_backlog: [],
    corrective: [],
    adhoc: [],
    other: [],
    targets: [],
    projects: [],
    specialty: [],
    next_week: []
  };
  const visible = params.tasks.filter((t) => isTaskVisibleInWeek(t, params.prevSentAt));
  visible.forEach((task, idx) => {
    const key = KIND_TO_SECTION[task.kind];
    buckets[key].push(taskToWeeklyRow(task, idx));
  });
  const sections: WeeklySections = buckets;
  const issues = validateBookInfo(params.info);
  return {
    data: {
      info: params.info,
      year: params.year,
      sections,
      bddkGroups: params.bddkGroups,
      nextWeekLeaves: params.nextWeekLeaves
    },
    issues
  };
};

export interface QuickPasteDraft {
  readonly kind: WeeklyTaskKind;
  readonly detail: Record<string, string>;
  readonly assigneeText: string;
  readonly progress: number;
  readonly statusText: string;
  readonly state: "mo" | "xong";
}

/**
 * Dán nhiều dòng từ Excel (tab-separated) hoặc Zalo (mỗi dòng 1 việc) để thêm nhanh vào mục đang mở.
 * Bỏ dòng trống, tự nhận số % nếu cột chứa "100%" hoặc số 0..100.
 */
export const parseQuickPasteRows = (section: WeeklyBookSectionKey, raw: string): QuickPasteDraft[] => {
  const kind = SECTION_TO_KIND[section];
  const lines = raw
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const out: QuickPasteDraft[] = [];
  for (const line of lines) {
    const cols = line.split("\t").map((c) => c.trim());
    const parsePct = (s: string | undefined): number | null => {
      if (!s) return null;
      const m = /^(\d{1,3})\s*%?$/.exec(s);
      if (!m) return null;
      const n = Number(m[1]);
      return n >= 0 && n <= 100 ? n : null;
    };
    if (section === "corrective") {
      const progress = parsePct(cols[3]) ?? 0;
      out.push({
        kind,
        detail: {
          item_tag: cols[0] ?? "",
          content: cols[1] ?? cols[0] ?? "",
          area: cols[2] ?? "",
          result: progress === 100 ? "Đạt" : "Đang xử lý"
        },
        assigneeText: cols[5] ?? "",
        progress,
        statusText: cols[4] ?? "",
        state: progress === 100 ? "xong" : "mo"
      });
    } else if (section === "pm_backlog") {
      out.push({
        kind,
        detail: {
          month: cols[0] ?? "",
          wo_tag: cols[1] ?? cols[0] ?? "",
          reason: cols[2] ?? "Khác",
          action_plan: cols[3] ?? ""
        },
        assigneeText: cols[4] ?? "",
        progress: 0,
        statusText: cols[3] ?? "",
        state: "mo"
      });
    } else if (section === "next_week") {
      out.push({
        kind,
        detail: {
          content: cols[0] ?? "",
          timing: cols[2] ?? "Trong tuần"
        },
        assigneeText: cols[1] ?? "",
        progress: 0,
        statusText: "",
        state: "mo"
      });
    } else if (section === "adhoc") {
      const progress = parsePct(cols[2]) ?? 0;
      out.push({
        kind,
        detail: {
          item: cols[0] ?? "",
          content: cols[1] ?? cols[0] ?? ""
        },
        assigneeText: cols[4] ?? "",
        progress,
        statusText: cols[3] ?? "",
        state: progress === 100 ? "xong" : "mo"
      });
    } else if (section === "other") {
      const progress = parsePct(cols[2]) ?? 100;
      out.push({
        kind,
        detail: {
          category: cols[1] ? cols[0] : "Khác",
          content: cols[1] ?? cols[0] ?? ""
        },
        assigneeText: "",
        progress,
        statusText: cols[3] ?? "",
        state: progress === 100 ? "xong" : "mo"
      });
    } else if (section === "projects") {
      const progress = parsePct(cols[2]) ?? 0;
      out.push({
        kind,
        detail: {
          category: cols[1] ? cols[0] : "Cải tiến",
          title: cols[1] ?? cols[0] ?? ""
        },
        assigneeText: cols[4] ?? "",
        progress,
        statusText: cols[3] ?? "",
        state: progress === 100 ? "xong" : "mo"
      });
    } else if (section === "specialty") {
      out.push({
        kind,
        detail: {
          system: cols[0] ?? "",
          origin: "Tồn đọng",
          equipment: cols[1] ?? cols[0] ?? "",
          condition: cols[2] ?? ""
        },
        assigneeText: cols[4] ?? "",
        progress: 0,
        statusText: cols[3] ?? "",
        state: "mo"
      });
    } else if (section === "targets") {
      out.push({
        kind,
        detail: {
          item: cols[0] ?? "",
          requirement: cols[1] ?? "",
          planned: cols[2] ?? "",
          accumulated: cols[3] ?? "",
          unit: cols[4] ?? ""
        },
        assigneeText: cols[5] ?? "",
        progress: 0,
        statusText: "",
        state: "mo"
      });
    }
  }
  return out;
};
