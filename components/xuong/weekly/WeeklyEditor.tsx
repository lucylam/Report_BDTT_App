"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, Textarea } from "@/components/ui";
import { fetchJson } from "@/components/xuong/leave/shared";
import { KIND_TO_SECTION, parseQuickPasteRows, SECTION_TO_KIND, type WeeklyBookSectionKey } from "@/lib/xuong/weekly/tasks";
import { WEEKLY_SECTIONS } from "@/lib/xuong/weekly/template";
import type { WeeklyTaskRecord } from "@/lib/xuong/weekly/types";
import type { WeeklyTeamResponse } from "@/lib/xuong/weekly/view";
import { weekFriday, weekMonth } from "@/lib/xuong/weekly/week";
import { Box } from "./parts";
import { WeeklyNumbersCard, type WeeklyNumbersDraft } from "./WeeklyNumbersCard";
import { WeeklyTaskSection, type TaskPatchBody } from "./WeeklyTaskSection";
import s from "./weekly.module.css";

const BOOK_SECTIONS = WEEKLY_SECTIONS.filter((sec): sec is (typeof WEEKLY_SECTIONS)[number] & { readonly key: WeeklyBookSectionKey } => sec.key !== "pm_monthly");

/** Các mục của trang Nhập tuần theo đúng thứ tự báo cáo 1 → 10 (góp ý Đội trưởng 17/12). */
type EditorStep = "bddk" | "year" | WeeklyBookSectionKey | "comment";

interface StepGroup {
  readonly label: string;
  readonly steps: readonly EditorStep[];
}

const STEP_GROUPS: readonly StepGroup[] = [
  { label: "Ⅰ · Bảo dưỡng định kỳ", steps: ["bddk", "year", "pm_backlog"] },
  { label: "Ⅱ · Sửa chữa & phát sinh", steps: ["corrective", "adhoc", "other"] },
  { label: "Ⅲ · KHMT, dự án, chuyên ngành", steps: ["targets", "projects", "specialty"] },
  { label: "Ⅳ · Tuần tới & nhận xét", steps: ["next_week", "comment"] }
];
const SHORT_TITLES: Partial<Record<WeeklyBookSectionKey, string>> = {
  pm_backlog: "Tồn đọng BDĐK",
  corrective: "Sửa chữa đột xuất",
  adhoc: "Phát sinh",
  other: "Công việc khác",
  targets: "KHMT",
  projects: "Dự án, cải tiến",
  specialty: "Chuyên ngành",
  next_week: "Kế hoạch tuần tới"
};
const STEP_ORDER: readonly EditorStep[] = STEP_GROUPS.flatMap((g) => g.steps);

const initialDraft = (d: WeeklyTeamResponse): WeeklyNumbersDraft => ({
  cutoffDate: d.data?.info.cutoffDate ?? weekFriday(d.week),
  bddkGroups: d.bddkGroups ?? [],
  cmTotal: d.data?.info.cmTotal === null || d.data?.info.cmTotal === undefined ? "" : String(d.data.info.cmTotal),
  cmPassed: d.data?.info.cmPassed === null || d.data?.info.cmPassed === undefined ? "" : String(d.data.info.cmPassed),
  cmFailed: d.data?.info.cmFailed === null || d.data?.info.cmFailed === undefined ? "" : String(d.data.info.cmFailed),
  cmMonitoring: d.data?.info.cmMonitoring === null || d.data?.info.cmMonitoring === undefined ? "" : String(d.data.info.cmMonitoring),
  cmCarry: String(d.data?.info.cmCarry ?? 0),
  comment: d.data?.info.comment ?? "",
  proposal: d.data?.info.proposal ?? "",
  proposalToWorkshop: Boolean(d.data?.info.proposalToWorkshop)
});

export const WeeklyEditor = ({
  data,
  onReload,
  onToast,
  onRegisterFlush
}: {
  readonly data: WeeklyTeamResponse;
  readonly onReload: () => Promise<void>;
  readonly onToast: (msg: string) => void;
  readonly onRegisterFlush?: (fn: (() => Promise<void>) | null) => void;
}): React.ReactElement => {
  const [draft, setDraft] = useState<WeeklyNumbersDraft>(() => initialDraft(data));
  const [step, setStep] = useState<EditorStep>("bddk");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [busy, setBusy] = useState(false);
  const timerRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const draftRef = useRef(draft);
  const persistRef = useRef<(next: WeeklyNumbersDraft) => Promise<void>>(async () => undefined);

  const monthNumber = Number(weekMonth(data.week).slice(5));

  const tasksBySection = useMemo(() => {
    const map: Record<WeeklyBookSectionKey, WeeklyTaskRecord[]> = {
      pm_backlog: [],
      corrective: [],
      adhoc: [],
      other: [],
      targets: [],
      projects: [],
      specialty: [],
      next_week: []
    };
    for (const t of data.tasks ?? []) {
      map[KIND_TO_SECTION[t.kind]].push(t);
    }
    return map;
  }, [data.tasks]);

  const persistNumbers = async (
    next: WeeklyNumbersDraft,
    monthUpdates?: readonly { readonly month: string; readonly planned: number; readonly done: number }[]
  ): Promise<void> => {
    setSaveState("saving");
    const r = await fetchJson<{ ok: true }>("/api/xuong/bao-cao-tuan/so-lieu", {
      method: "PUT",
      body: JSON.stringify({
        donVi: data.unitId,
        tuan: data.week,
        cutoffDate: next.cutoffDate,
        bddkGroups: next.bddkGroups,
        cmTotal: next.cmTotal === "" ? null : Number(next.cmTotal),
        cmPassed: next.cmPassed === "" ? null : Number(next.cmPassed),
        cmFailed: next.cmFailed === "" ? null : Number(next.cmFailed),
        cmMonitoring: next.cmMonitoring === "" ? null : Number(next.cmMonitoring),
        cmCarry: Math.max(0, Math.round(Number(next.cmCarry) || 0)),
        comment: next.comment,
        proposal: next.proposal,
        proposalToWorkshop: next.proposalToWorkshop,
        monthUpdates
      })
    });
    if (r.ok) {
      dirtyRef.current = false;
      setSaveState("saved");
    } else {
      setSaveState("error");
      onToast(r.error);
    }
  };

  const patchDraft = (patch: Partial<WeeklyNumbersDraft>): void => {
    dirtyRef.current = true;
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      draftRef.current = next;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => void persistNumbers(next), 650);
      return next;
    });
  };

  useEffect(() => {
    draftRef.current = draft;
    persistRef.current = persistNumbers;
  });

  useEffect(() => {
    const flush = async (): Promise<void> => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (dirtyRef.current) {
        await persistRef.current(draftRef.current);
      }
    };
    onRegisterFlush?.(flush);
    return () => {
      onRegisterFlush?.(null);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [onRegisterFlush]);

  const countFromScdx = (): void => {
    const list = tasksBySection.corrective;
    const dat = list.filter((t) => (t.detail.result || "") === "Đạt" || t.progress >= 100).length;
    const chuaDat = list.filter((t) => (t.detail.result || "") === "Chưa đạt" && t.progress < 100).length;
    const theoDoi = Math.max(0, list.length - dat - chuaDat);
    patchDraft({
      cmTotal: String(list.length),
      cmPassed: String(dat),
      cmFailed: String(chuaDat),
      cmMonitoring: String(theoDoi)
    });
    onToast(`Đã đếm ${list.length} mục SCĐX từ danh sách.`);
  };

  const handleAdd = async (section: WeeklyBookSectionKey): Promise<void> => {
    setBusy(true);
    const kind = SECTION_TO_KIND[section];
    const r = await fetchJson<{ ok: true }>("/api/xuong/bao-cao-tuan/cong-viec", {
      method: "POST",
      body: JSON.stringify({
        donVi: data.unitId,
        tuan: data.week,
        items: [{ kind, detail: section === "next_week" ? { timing: "Trong tuần" } : {}, progress: 0 }]
      })
    });
    setBusy(false);
    if (!r.ok) return onToast(r.error);
    await onReload();
  };

  const handlePasteBatch = async (section: WeeklyBookSectionKey, raw: string): Promise<void> => {
    const items = parseQuickPasteRows(section, raw);
    if (!items.length) return;
    setBusy(true);
    const r = await fetchJson<{ ok: true }>("/api/xuong/bao-cao-tuan/cong-viec", {
      method: "POST",
      body: JSON.stringify({ donVi: data.unitId, tuan: data.week, items })
    });
    setBusy(false);
    if (!r.ok) return onToast(r.error);
    onToast(`Đã thêm ${items.length} dòng.`);
    await onReload();
  };

  const handleUpdateTask = async (taskId: string, patch: TaskPatchBody): Promise<void> => {
    setBusy(true);
    const r = await fetchJson<{ ok: true }>("/api/xuong/bao-cao-tuan/cong-viec", {
      method: "PATCH",
      body: JSON.stringify({ donVi: data.unitId, tuan: data.week, id: taskId, ...patch })
    });
    setBusy(false);
    if (!r.ok) return onToast(r.error);
    await onReload();
  };

  const handleDeleteTask = async (taskId: string): Promise<void> => {
    setBusy(true);
    const r = await fetchJson<{ ok: true }>(
      `/api/xuong/bao-cao-tuan/cong-viec?donVi=${encodeURIComponent(data.unitId)}&id=${encodeURIComponent(taskId)}`,
      { method: "DELETE" }
    );
    setBusy(false);
    if (!r.ok) return onToast(r.error);
    await onReload();
  };

  const stepInfo = (key: EditorStep): { readonly no: string; readonly title: string; readonly short: string; readonly count: string; readonly missing: boolean } => {
    if (key === "bddk") {
      const filled = draft.bddkGroups.some((g) => g.kh > 0);
      return { no: "1", title: `BDĐK tháng ${monthNumber} theo Tổ chuyên môn`, short: "BDĐK theo Tổ", count: filled ? `${draft.bddkGroups.length} tổ` : "chưa nhập", missing: !filled };
    }
    if (key === "year") {
      return { no: "2", title: "Lũy kế năm BDĐK", short: "Lũy kế năm", count: `${(data.data?.year ?? []).length} tháng`, missing: false };
    }
    if (key === "comment") {
      const filled = draft.comment.trim() !== "";
      return { no: "10", title: "Nhận xét & Đề xuất của Đội trưởng", short: "Nhận xét", count: filled ? "đã điền" : "chưa điền", missing: !filled };
    }
    const spec = BOOK_SECTIONS.find((x) => x.key === key) ?? BOOK_SECTIONS[0];
    const title = key === "specialty" ? data.specialtyTitle : spec.title;
    return { no: spec.no, title, short: SHORT_TITLES[key] ?? title, count: String(tasksBySection[key].length), missing: false };
  };

  const index = STEP_ORDER.indexOf(step);
  const prev = index > 0 ? STEP_ORDER[index - 1] : null;
  const next = index < STEP_ORDER.length - 1 ? STEP_ORDER[index + 1] : null;
  const cur = stepInfo(step);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const go = (key: EditorStep): void => {
    setStep(key);
    // Đưa đầu mục mới vào tầm nhìn (trên điện thoại nút Sau nằm cuối trang dài).
    window.requestAnimationFrame(() => {
      const el = contentRef.current;
      if (!el) return;
      if (el.getBoundingClientRect().top < 0) {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollIntoView({ block: "start", behavior: reduced ? "instant" : "smooth" });
      }
    });
  };

  const numbersProps = {
    draft,
    monthNumber,
    onChange: patchDraft,
    onCountFromScdx: countFromScdx,
    onSaveMonthRow: (row: { readonly month: string; readonly planned: number; readonly done: number }) => {
      void persistNumbers(draft, [row]).then(() => {
        onToast(`Đã lưu số chốt tháng ${row.month}`);
        void onReload();
      });
    },
    yearMonths: data.data?.year ?? []
  };

  const taskSection = (key: WeeklyBookSectionKey): React.ReactElement => (
    <WeeklyTaskSection
      busy={busy}
      heading={key === "corrective" ? "Danh sách SCĐX" : "Danh sách việc"}
      members={data.members ?? []}
      nextWeekLeaves={data.nextWeekLeaves ?? []}
      onAdd={(sec) => void handleAdd(sec)}
      onDelete={(id) => void handleDeleteTask(id)}
      onPasteBatch={(sec, raw) => void handlePasteBatch(sec, raw)}
      onUpdate={(id, patch) => void handleUpdateTask(id, patch)}
      section={key}
      tasks={tasksBySection[key]}
      title={stepInfo(key).title}
      week={data.week}
    />
  );

  const body = (): React.ReactElement => {
    if (step === "bddk") return <WeeklyNumbersCard part="bddk" {...numbersProps} />;
    if (step === "year") return <WeeklyNumbersCard part="year" {...numbersProps} />;
    if (step === "comment") {
      return (
        <Box flag={cur.missing ? "Chưa điền nhận xét" : undefined} no={10} title={cur.title} tone={cur.missing ? "warn" : null}>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-[0.8125rem] font-medium text-[var(--text-muted)]">
              Nhận xét chung trong tuần
              <Textarea
                className="mt-1.5 min-h-24"
                onChange={(e) => patchDraft({ comment: e.target.value })}
                placeholder="Đánh giá tiến độ, khó khăn nổi bật trong tuần…"
                value={draft.comment}
              />
            </label>
            <div className="flex flex-col gap-2">
              <label className="text-[0.8125rem] font-medium text-[var(--text-muted)]">
                Kiến nghị / Đề xuất
                <Textarea
                  className="mt-1.5 min-h-20"
                  onChange={(e) => patchDraft({ proposal: e.target.value })}
                  placeholder="Đề xuất vật tư, phối hợp đơn vị ngoài, xử lý tồn đọng…"
                  value={draft.proposal}
                />
              </label>
              <label className="flex items-center gap-2 text-[0.8438rem] font-medium text-[var(--foreground)]">
                <input
                  checked={draft.proposalToWorkshop}
                  className="h-4 w-4 accent-[var(--v10-emerald)]"
                  onChange={(e) => patchDraft({ proposalToWorkshop: e.target.checked })}
                  type="checkbox"
                />
                Đưa đề xuất này lên Báo cáo Xưởng
              </label>
            </div>
          </div>
        </Box>
      );
    }
    if (step === "corrective") {
      return (
        <Box aside={`${tasksBySection.corrective.length} dòng`} no={4} title={cur.title}>
          <div className={s.stack}>
            <WeeklyNumbersCard part="scdx" {...numbersProps} />
            {taskSection("corrective")}
          </div>
        </Box>
      );
    }
    return (
      <Box aside={`${tasksBySection[step].length} dòng`} no={cur.no} title={cur.title}>
        {taskSection(step)}
      </Box>
    );
  };

  return (
    <div className={s.stack}>
      <div className="v10-toolbar justify-between text-[0.7812rem]">
        <span>
          <b>Sổ công việc sống của đội:</b> việc chưa 100% tự chuyển qua tuần sau; việc đạt 100% sau khi chốt tuần tự vào Sổ lịch sử năm.
        </span>
        <div className="flex items-center gap-2">
          {saveState === "saving" ? (
            <Badge tone="info">Đang lưu…</Badge>
          ) : saveState === "saved" ? (
            <Badge tone="success">Đã lưu tự động</Badge>
          ) : saveState === "error" ? (
            <Badge tone="danger">Lỗi lưu</Badge>
          ) : null}
          <Button
            disabled={saveState === "saving"}
            onClick={() => void persistNumbers(draft).then(() => onReload())}
            size="sm"
            variant="secondary"
          >
            Lưu &amp; cập nhật Dashboard
          </Button>
        </div>
      </div>

      <div className={s.editLayout}>
        <nav aria-label="Các mục báo cáo tuần" className={s.rail}>
          {STEP_GROUPS.map((g) => (
            <div key={g.label}>
              <div className={s.railGroup}>{g.label}</div>
              {g.steps.map((key) => {
                const info = stepInfo(key);
                return (
                  <button
                    aria-current={key === step ? "step" : undefined}
                    className={`${s.railItem} ${key === step ? s.railOn : ""}`}
                    key={key}
                    onClick={() => go(key)}
                    type="button"
                  >
                    <span className={s.railNo}>{info.no}</span>
                    <span className={s.railLabel}>{info.short}</span>
                    <span className={`${s.railCount} ${info.missing ? s.railMissing : ""}`}>{info.count}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className={s.stack} ref={contentRef}>
          <nav aria-label="Các mục báo cáo tuần (thanh ngang)" className={`${s.toc} ${s.stepChips}`}>
            {STEP_ORDER.map((key) => {
              const info = stepInfo(key);
              return (
                <button
                  aria-current={key === step ? "step" : undefined}
                  className={key === step ? s.tocOn : info.missing ? s.tocCrit : undefined}
                  key={key}
                  onClick={() => go(key)}
                  type="button"
                >
                  <b>{info.no}</b>
                  {info.short}
                  <span className={s.tocCount}>{info.count}</span>
                </button>
              );
            })}
          </nav>

          <div className={s.stepPicker}>
            <label className="sr-only" htmlFor="weekly-step">
              Chọn mục báo cáo
            </label>
            <select id="weekly-step" onChange={(e) => go(e.target.value as EditorStep)} value={step}>
              {STEP_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.steps.map((key) => {
                    const info = stepInfo(key);
                    return (
                      <option key={key} value={key}>
                        {`${info.no} / 10 · ${info.short} (${info.count})`}
                      </option>
                    );
                  })}
                </optgroup>
              ))}
            </select>
            <div aria-hidden="true" className={s.stepBar}>
              {STEP_ORDER.map((key, i) => (
                <i className={i < index ? s.stepDone : i === index ? s.stepCur : undefined} key={key} />
              ))}
            </div>
          </div>

          {body()}

          <div className={s.stepFoot}>
            {prev ? (
              <Button onClick={() => go(prev)} variant="secondary">
                ‹ {stepInfo(prev).no}. {stepInfo(prev).short}
              </Button>
            ) : (
              <span />
            )}
            {next ? (
              <Button onClick={() => go(next)} variant="primary">
                {stepInfo(next).no}. {stepInfo(next).short} ›
              </Button>
            ) : (
              <span className={`${s.mut} ${s.sm}`}>Đã tới mục cuối. Kiểm lại rồi bấm Gửi Quản đốc ở đầu trang.</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
