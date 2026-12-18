"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button } from "@/components/ui";
import { V10PillTabs } from "@/components/v10/V10Visuals";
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

const BOOK_SECTIONS = WEEKLY_SECTIONS.filter((sec): sec is (typeof WEEKLY_SECTIONS)[number] & { readonly key: WeeklyBookSectionKey } => sec.key !== "pm_monthly" && ["pm_backlog", "corrective", "adhoc", "projects", "next_week"].includes(sec.key));

const initialDraft = (d: WeeklyTeamResponse): WeeklyNumbersDraft => ({
  cutoffDate: d.data?.info.cutoffDate ?? weekFriday(d.week),
  pmPlanned: String(d.data?.info.pmPlanned ?? ""),
  pmWeekDone: String(d.data?.info.pmWeekDone ?? d.view?.bddk.weekDone ?? ""),
  pmDone: String(d.data?.info.pmDone ?? ""),
  pmNote: d.data?.info.pmNote ?? (d.bddkGroups ?? []).map(g => [g.lyDo, g.ghiChu].filter(Boolean).join(" · ")).filter(Boolean).join("; "),
  cmTotal: d.data?.info.cmTotal === null || d.data?.info.cmTotal === undefined ? "" : String(d.data.info.cmTotal),
  cmPassed: d.data?.info.cmPassed === null || d.data?.info.cmPassed === undefined ? "" : String(d.data.info.cmPassed),
  cmFailed: d.data?.info.cmFailed === null || d.data?.info.cmFailed === undefined ? "" : String(d.data.info.cmFailed),
  cmMonitoring: d.data?.info.cmMonitoring === null || d.data?.info.cmMonitoring === undefined ? "" : String(d.data.info.cmMonitoring),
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
  const [activeSec, setActiveSec] = useState<WeeklyBookSectionKey>("corrective");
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
        pmPlanned: next.pmPlanned === "" ? null : Number(next.pmPlanned),
        pmWeekDone: next.pmWeekDone === "" ? null : Number(next.pmWeekDone),
        pmDone: next.pmDone === "" ? null : Number(next.pmDone),
        pmNote: next.pmNote,
        cmTotal: next.cmTotal === "" ? null : Number(next.cmTotal),
        cmPassed: next.cmPassed === "" ? null : Number(next.cmPassed),
        cmFailed: next.cmFailed === "" ? null : Number(next.cmFailed),
        cmMonitoring: next.cmMonitoring === "" ? null : Number(next.cmMonitoring),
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

  const activeSpec = BOOK_SECTIONS.find((x) => x.key === activeSec) ?? BOOK_SECTIONS[0];

  return (
    <div className={s.stack}>
      <div className="v10-toolbar justify-between text-[12.5px]">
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

      <WeeklyNumbersCard
        draft={draft}
        monthNumber={monthNumber}
        onChange={patchDraft}
        onCountFromScdx={countFromScdx}
        onSaveMonthRow={(row) => {
          void persistNumbers(draft, [row]).then(() => {
            onToast(`Đã lưu số chốt tháng ${row.month}`);
            void onReload();
          });
        }}
        yearMonths={data.data?.year ?? []}
      />

      <Box title="Nội dung báo cáo tuần">
        <div className="mb-3">
          <V10PillTabs
            activeKey={activeSec}
            ariaLabel="Danh sách công việc đang mở"
            items={BOOK_SECTIONS.map((sec) => {
              const count = tasksBySection[sec.key].length;
              const title = sec.key === "adhoc" ? "Công việc phát sinh đã xử lý" : sec.title;
              return { key: sec.key, label: `${sec.no}. ${title} (${count})` };
            })}
            onChange={(key) => setActiveSec(key)}
            size="sm"
          />
        </div>
        <WeeklyTaskSection
          busy={busy}
          members={data.members ?? []}
          nextWeekLeaves={data.nextWeekLeaves ?? []}
          onAdd={(sec) => void handleAdd(sec)}
          onDelete={(id) => void handleDeleteTask(id)}
          onPasteBatch={(sec, raw) => void handlePasteBatch(sec, raw)}
          onUpdate={(id, patch) => void handleUpdateTask(id, patch)}
          section={activeSpec.key}
          tasks={tasksBySection[activeSpec.key]}
          title={activeSpec.key === "specialty" ? data.specialtyTitle : activeSpec.title}
          week={data.week}
        />
      </Box>


    </div>
  );
};
