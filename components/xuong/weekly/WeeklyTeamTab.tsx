"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Badge, Button } from "@/components/ui";
import { V10DonutCard, V10KpiCard, V10PageMotion, V10PillTabs, V10RoundedBarChart, V10WorkflowStepper, type V10WorkflowStep } from "@/components/v10/V10Visuals";
import { fetchJson, PromptDialog, Toast, useToast, type PromptRequest } from "@/components/xuong/leave/shared";
import { WeeklyReportExport, teamEmailReport } from "./WeeklyReportExport";
import { exportTeamWeeklyXlsx } from "@/lib/xuong/weekly/export";
import { pctOf, rowChangeOf, type AttentionItem, type RowChange, type TeamWeekView } from "@/lib/xuong/weekly/compute";
import { WEEKLY_DETAIL_COLUMNS, WEEKLY_SECTIONS, type WeeklySectionKey } from "@/lib/xuong/weekly/template";
import { WEEKLY_STATUS_LABELS, type WeeklyData, type WeeklyIssue, type WeeklyRow } from "@/lib/xuong/weekly/types";
import type { WeeklySyncResponse, WeeklyTeamResponse } from "@/lib/xuong/weekly/view";
import { weekLabel } from "@/lib/xuong/weekly/week";
import { ageLabel } from "@/lib/xuong/weekly/compute";
import {
  Box,
  Columns,
  Loading,
  fmtDate,
  fmtDateTime,
  HBars,
  LineMini,
  Meter,
  TableView,
  ToneBadge,
  vn,
  weekShort,
  WeeklyStatusBadge
} from "./parts";
import { WeeklyEditor } from "./WeeklyEditor";
import { WeeklyHistoryLedger } from "./WeeklyHistoryLedger";
import s from "./weekly.module.css";

type Mode = "dash" | "edit" | "detail" | "ledger";

const CHANGE_LABEL: Readonly<Record<RowChange, string>> = { moi: "Mới", cap_nhat: "Đã cập nhật", khong_doi: "Không đổi" };
const CHANGE_TONE: Readonly<Record<RowChange, "info" | "success" | "neutral">> = { moi: "info", cap_nhat: "success", khong_doi: "neutral" };

/** fetchJson của màn nghỉ phép gắn Content-Type JSON; tải file cần để trình duyệt tự đặt multipart. */
const postForm = async <T,>(url: string, form: FormData): Promise<{ ok: true; data: T } | { ok: false; error: string }> => {
  try {
    const response = await fetch(url, { method: "POST", body: form, cache: "no-store" });
    const payload = (await response.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null;
    if (!response.ok || !payload || payload.ok === false) return { ok: false, error: payload?.error || "Không kết nối được máy chủ." };
    return { ok: true, data: payload };
  } catch {
    return { ok: false, error: "Mất kết nối máy chủ. Thử lại sau." };
  }
};

const rowAnchor = (section: string, id: string): string => `wr-${section}-${id}`.replace(/[^A-Za-z0-9_-]/g, "_");

/** Cột hiển thị ở chế độ Chi tiết (nhãn tiếng Việt). */
const DATE_COLS = new Set(["start_date", "end_date", "date"]);
const LONG_COLS = new Set(["content", "status_note", "reason", "action_plan", "requirement", "condition", "current_action", "solution", "note"]);

export const WeeklyTeamTab = ({
  unitId,
  week,
  onChange
}: {
  readonly unitId: string | null;
  readonly week: string | null;
  readonly onChange: (patch: { readonly donVi?: string | null; readonly tuan?: string | null }) => void;
}): React.ReactElement => {
  const [state, setState] = useState<{ status: "loading" } | { status: "error"; error: string } | { status: "ready"; data: WeeklyTeamResponse }>({ status: "loading" });
  const [mode, setMode] = useState<Mode>("dash");
  const [busy, setBusy] = useState(false);
  const [prompt, setPrompt] = useState<PromptRequest | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const editorFlushRef = useRef<(() => Promise<void>) | null>(null);
  const toast = useToast();

  const registerFlush = useCallback((fn: (() => Promise<void>) | null): void => {
    editorFlushRef.current = fn;
  }, []);

  const load = useCallback(async () => {
    const q = new URLSearchParams();
    if (unitId) q.set("donVi", unitId);
    if (week) q.set("tuan", week);
    const result = await fetchJson<WeeklyTeamResponse>(`/api/xuong/bao-cao-tuan?${q.toString()}`);
    if (!result.ok && result.status === 403 && unitId) {
      onChange({ donVi: null });
      return;
    }
    setState(result.ok ? { status: "ready", data: result.data } : { status: "error", error: result.error });
  }, [onChange, unitId, week]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  useEffect(() => {
    if (!flash) return;
    const el = document.getElementById(flash);
    if (el) {
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "center", behavior: reducedMotion ? "instant" : "smooth" });
      el.classList.add(s.flash);
      const timer = window.setTimeout(() => {
        el.classList.remove(s.flash);
        setFlash(null);
      }, 600);
      return () => {
        window.clearTimeout(timer);
        el.classList.remove(s.flash);
      };
    }
  }, [flash, mode]);

  if (state.status === "loading") return <Loading />;
  if (state.status === "error") return <Alert tone="danger">{state.error}</Alert>;
  const d = state.data;
  const report = d.report;
  const view = d.view;
  const editable = !report || report.status === "draft" || report.status === "returned";
  const teamName = d.teams.find((t) => t.id === d.unitId)?.name ?? d.unitId;

  const afterSync = async (result: { ok: true; data: WeeklySyncResponse } | { ok: false; error: string }): Promise<void> => {
    setBusy(false);
    if (!result.ok) {
      toast.show(result.error);
      return;
    }
    toast.show(result.data.message);
    if (result.data.week !== d.week) onChange({ tuan: result.data.week });
    else await load();
  };

  const sync = async (): Promise<void> => {
    setBusy(true);
    await afterSync(await fetchJson<WeeklySyncResponse>("/api/xuong/bao-cao-tuan/dong-bo", { method: "POST", body: JSON.stringify({ donVi: d.unitId }) }));
  };

  const upload = async (file: File): Promise<void> => {
    setBusy(true);
    const form = new FormData();
    form.set("donVi", d.unitId);
    form.set("file", file);
    await afterSync(await postForm<WeeklySyncResponse>("/api/xuong/bao-cao-tuan/tai-file", form));
    if (fileRef.current) fileRef.current.value = "";
  };

  const act = async (action: "submit" | "approve" | "return", lyDo = ""): Promise<void> => {
    setBusy(true);
    const result = await fetchJson<{ ok: true }>("/api/xuong/bao-cao-tuan/hanh-dong", {
      method: "POST",
      body: JSON.stringify({ donVi: d.unitId, tuan: d.week, action, lyDo })
    });
    setBusy(false);
    toast.show(result.ok ? (action === "submit" ? "Đã gửi Quản đốc" : action === "approve" ? "Đã nhận báo cáo" : "Đã trả lại Đội trưởng") : result.error);
    if (result.ok) await load();
  };

  const switchMode = async (next: Mode): Promise<void> => {
    if (mode === "edit" && next !== "edit" && editorFlushRef.current) {
      await editorFlushRef.current();
      await load();
    }
    setMode(next);
  };

  const goto = (section: WeeklySectionKey | "info", rowId: string | null): void => {
    void switchMode("detail");
    setFlash(section === "info" ? (rowId === "proposal" ? "wr-proposal" : "wr-info") : rowAnchor(section, rowId ?? ""));
  };

  const blocking = d.issues.filter((i) => i.level === "error").length;
  const actions = (
    <div className={`${s.acts} ${s.noPrint}`}>
      {d.permissions.editBook && editable ? (
        <Button onClick={() => void switchMode(mode === "edit" ? "dash" : "edit")} size="sm" variant={mode === "edit" ? "primary" : "secondary"}>
          {mode === "edit" ? "Xem Tổng quan" : "Nhập tuần"}
        </Button>
      ) : null}
      {d.permissions.sync && editable ? (
        <>
          {d.source.configured ? (
            <Button disabled={busy} onClick={() => void sync()} size="sm" title="Đọc lại Google Sheet của đội" variant="secondary">
              Đồng bộ Sheet
            </Button>
          ) : null}
          <Button disabled={busy} onClick={() => fileRef.current?.click()} size="sm" variant="secondary">
            Nhập .xlsx
          </Button>
          <input
            accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            aria-label="Chọn file Excel báo cáo tuần"
            className="sr-only"
            data-testid="weekly-file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
            }}
            ref={fileRef}
            tabIndex={-1}
            type="file"
          />
        </>
      ) : null}
      {d.permissions.send && editable && (report || d.data) ? (
        <Button
          disabled={busy || blocking > 0}
          onClick={() =>
            setPrompt({
              title: "Gửi Quản đốc?",
              description: `Gửi báo cáo ${weekLabel(d.week)}. Sau khi gửi, báo cáo tuần này bị khóa (bản snapshot cố định); việc chưa 100% tiếp tục mở cho tuần sau.`,
              confirmLabel: "Gửi",
              needText: false,
              onConfirm: () => void act("submit")
            })
          }
          size="sm"
          title={blocking ? `Còn ${blocking} lỗi chặn gửi` : undefined}
        >
          Gửi Quản đốc
        </Button>
      ) : null}
      {d.permissions.receive && report?.status === "pending" ? (
        <Button disabled={busy} onClick={() => void act("approve")} size="sm">
          Đã nhận
        </Button>
      ) : null}
      {d.permissions.receive && (report?.status === "pending" || report?.status === "approved") ? (
        <Button
          disabled={busy}
          onClick={() =>
            setPrompt({
              title: "Trả lại Đội trưởng",
              description: "Ghi điều cần sửa. Đội sửa trực tiếp trên web rồi gửi lại.",
              confirmLabel: "Trả lại",
              needText: true,
              placeholder: "Lý do trả lại",
              danger: true,
              onConfirm: (text) => void act("return", text)
            })
          }
          size="sm"
          variant="danger"
        >
          Trả lại
        </Button>
      ) : null}
      {d.data && view ? (
        <Button onClick={() => exportTeamWeeklyXlsx(teamName, d.week, d.data!, view, d.names)} size="sm" variant="secondary">
          Xuất Excel
        </Button>
      ) : null}
      {mode !== "edit" && d.data && view ? <WeeklyReportExport fileName={`bao-cao-${d.unitId}-${d.week}`} report={teamEmailReport(teamName, d.week, report?.status ? WEEKLY_STATUS_LABELS[report.status] : "Nháp", d.data, view, d.names, d.specialtyTitle)} /> : null}
    </div>
  );

  const viewTabs: { key: Mode; label: string }[] = [
    { key: "dash", label: "Tổng quan" },
    ...(d.permissions.editBook && editable ? [{ key: "edit" as const, label: "Nhập tuần" }] : []),
    ...(d.data ? [{ key: "detail" as const, label: "Chi tiết" }] : []),
    { key: "ledger", label: "Lịch sử năm" }
  ];

  const bar = (
    <div className={`v10-card flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 ${s.noPrint}`}>
      <div className="flex flex-wrap items-center gap-2">
        {d.teams.length > 1 ? (
          <V10PillTabs
            activeKey={d.unitId}
            ariaLabel="Chọn đội"
            items={d.teams.map((t) => ({ key: t.id, label: t.shortName }))}
            onChange={(id) => onChange({ donVi: id })}
            size="sm"
          />
        ) : (
          <span className="rounded-full bg-[var(--v10-emerald-soft)] px-3 py-1 text-xs font-bold text-[var(--v10-emerald-strong)]">
            {teamName}
          </span>
        )}
        <label className="flex items-center gap-2 text-[12.5px] font-medium">
          <span className="v10-nowrap text-[var(--text-muted)]">Tuần</span>
          <select
            className="v10-select min-h-8 px-3 text-[12.5px]"
            onChange={(e) => onChange({ tuan: e.target.value })}
            value={d.week}
          >
            {d.weeks.map((w) => (
              <option key={w} value={w}>
                {weekLabel(w)}
                {w === d.currentWeek ? " · tuần này" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <V10PillTabs
        activeKey={mode}
        ariaLabel="Chế độ xem"
        items={viewTabs}
        onChange={(next) => void switchMode(next)}
        size="sm"
      />
    </div>
  );

  const hasData = Boolean(report || d.data);
  const teamWorkflowSteps: readonly V10WorkflowStep[] = [
    {
      key: "edit",
      label: "Cập nhật sổ việc",
      meta: report?.status === "returned" ? "Cần sửa lại" : blocking > 0 ? `${blocking} lỗi` : undefined,
      state:
        report?.status === "pending" || report?.status === "approved" || (hasData && blocking === 0 && report?.status !== "returned")
          ? "done"
          : report?.status === "returned"
            ? "danger"
            : "current"
    },
    {
      key: "submit",
      label: "Đội trưởng gửi QĐ",
      state:
        report?.status === "pending" || report?.status === "approved"
          ? "done"
          : (!report || report.status === "draft") && hasData && blocking === 0
            ? "current"
            : "upcoming"
    },
    {
      key: "receive",
      label: "Quản đốc tiếp nhận",
      state: report?.status === "approved" ? "done" : report?.status === "pending" ? "current" : "upcoming"
    },
    {
      key: "rollover",
      label: "Chốt tuần & chuyển việc tồn",
      state: report?.status === "approved" ? "done" : "upcoming"
    }
  ];

  const stepper = <V10WorkflowStepper steps={teamWorkflowSteps} />;

  const notes = (
    <>
      {report?.status === "returned" && report.returnReason ? <Alert tone="danger">Quản đốc trả lại: {report.returnReason}</Alert> : null}
      {report?.frozen ? (
        <Alert tone="info">
          Đang xem bản đã chốt khi gửi lúc {fmtDateTime(report.sentAt)}. Muốn sửa: Quản đốc trả lại.
        </Alert>
      ) : null}
    </>
  );

  if (mode === "ledger") {
    return (
      <div className={s.dash}>
        {bar}
        <WeeklyHistoryLedger initialYear={Number(d.week.slice(0, 4))} teamName={teamName} unitId={d.unitId} />
        <Toast message={toast.message} />
      </div>
    );
  }

  if (!d.data || !view) {
    return (
      <div className={s.dash}>
        {bar}
        {stepper}
        <div className={s.band}>
          <div>
            <div className={s.eyebrow}>
              {teamName} · {weekLabel(d.week)} <WeeklyStatusBadge status={null} />
            </div>
            <h2 className={s.headline}>Tuần này chưa có báo cáo</h2>
            <div className={s.subline}>
              Đội nhập trực tiếp trên web (bấm &quot;Nhập tuần&quot;) hoặc tải file .xlsx theo mẫu chung. Hạn gửi {fmtDateTime(d.deadline)}.
            </div>
          </div>
          {actions}
        </div>
        {notes}
        <details className={`${s.noPrint} ${s.compactHistory}`}><summary>Lịch sử các tuần ({d.history.length})</summary><HistoryBox data={d} onPick={(w) => onChange({ tuan: w })} /></details>
        <Toast message={toast.message} />
      </div>
    );
  }

  return (
    <div className={s.dash}>
      {bar}
      {stepper}
      <div className={s.band}>
        <div>
          <div className={s.eyebrow}>
            {teamName} · {weekLabel(d.week)} <WeeklyStatusBadge status={report?.status ?? "draft"} />
            {blocking ? <Badge tone="danger">{blocking} lỗi chặn gửi</Badge> : null}
          </div>
          <h2 className={s.headline}>{view.headline}</h2>
          <div className={s.subline}>
            {view.subline} ·{" "}
            {report?.sentAt
              ? `gửi ${fmtDateTime(report.sentAt)}${report.lateMinutes ? ` · trễ ${report.lateMinutes} phút` : ""}`
              : `hạn gửi ${fmtDateTime(d.deadline)}`}
            {report?.syncedAt ? ` · đồng bộ ${fmtDateTime(report.syncedAt)}` : ""}
          </div>
        </div>
        {actions}
      </div>
      {notes}
      {mode === "edit" && d.permissions.editBook && editable ? (
        <V10PageMotion className={s.dash} key="edit">
          <WeeklyEditor data={d} key={`${d.unitId}-${d.week}`} onRegisterFlush={registerFlush} onReload={load} onToast={toast.show} />
        </V10PageMotion>
      ) : mode === "dash" ? (
        <V10PageMotion className={s.dash} key="dash">
          <TeamDashboard data={d.data} goto={goto} issues={d.issues} names={d.names} specialtyTitle={d.specialtyTitle} view={view} />
        </V10PageMotion>
      ) : (
        <V10PageMotion className={s.dash} key="detail">
          <TeamDetail data={d.data} issues={d.issues} names={d.names} specialtyTitle={d.specialtyTitle} view={view} />
        </V10PageMotion>
      )}
      <details className={`${s.noPrint} ${s.compactHistory}`}>
        <summary>Lịch sử các tuần ({d.history.length}) · Nhật ký ({d.audit.length})</summary>
        <div className={s.row2}>
        <HistoryBox data={d} onPick={(w) => onChange({ tuan: w })} />
        <Box title="Nhật ký">
          {d.audit.length ? (
            <ol className={s.log}>
              {d.audit.map((a, i) => (
                <li key={`${a.at}-${i}`}>
                  {fmtDateTime(a.at)} · <b>{a.actorName}</b>: {a.text}
                </li>
              ))}
            </ol>
          ) : (
            <p className={`${s.mut} ${s.sm}`}>Chưa có.</p>
          )}
        </Box>
        </div>
      </details>
      <PromptDialog onClose={() => setPrompt(null)} request={prompt} />
      <Toast message={toast.message} />
    </div>
  );
};

const HistoryBox = ({ data, onPick }: { readonly data: WeeklyTeamResponse; readonly onPick: (week: string) => void }): React.ReactElement => (
  <Box aside={`${data.history.length} tuần trước`} title="Lịch sử các tuần">
    {data.history.length ? (
      <div className={s.scroll}>
        <table className={s.t}>
          <thead>
            <tr>
              <th>Tuần</th>
              <th>Trạng thái</th>
              <th className={s.r}>BDĐK %</th>
              <th className={s.r}>SCĐX đạt %</th>
              <th>Gửi lúc</th>
            </tr>
          </thead>
          <tbody>
            {data.history.map((h) => (
              <tr key={h.week}>
                <td>
                  <button className={s.linkBtn} onClick={() => onPick(h.week)} type="button">
                    {weekLabel(h.week)}
                  </button>
                </td>
                <td>
                  <WeeklyStatusBadge status={h.status} />
                </td>
                <td className={s.r}>{vn(h.bddkPct)}</td>
                <td className={s.r}>{vn(h.scdxPct)}</td>
                <td className={s.nw}>
                  {fmtDateTime(h.sentAt)}
                  {h.lateMinutes ? ` · trễ ${h.lateMinutes}′` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <p className={`${s.mut} ${s.sm}`}>Chưa có tuần trước.</p>
    )}
  </Box>
);

const personText = (codes: string, names: Readonly<Record<string, string>>): string =>
  codes
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => names[c] ?? c)
    .join(", ");

const AttentionList = ({ items, goto }: { readonly items: readonly AttentionItem[]; readonly goto: (section: WeeklySectionKey | "info", rowId: string | null) => void }): React.ReactElement =>
  items.length ? (
    <ul className={s.att}>
      {items.map((item, i) => (
        <li key={`${item.label}-${i}`}>
          <button className={s.attBtn} onClick={() => goto(item.section, item.rowId)} type="button">
            <ToneBadge tone={item.tone}>{item.label}</ToneBadge>
            <span>
              <b>{item.title}</b>
              {item.detail ? <span className={`${s.mut} ${s.sm} ${s.pre}`}>{item.detail}</span> : null}
            </span>
            <span aria-hidden="true" className={s.mut}>
              ›
            </span>
          </button>
        </li>
      ))}
    </ul>
  ) : (
    <ToneBadge tone="good">Không có việc cần chú ý</ToneBadge>
  );

const PctCell = ({ value }: { readonly value: number | null }): React.ReactElement => <>{value === null ? "—" : `${vn(value, 0)}%`}</>;

const TeamDashboard = ({
  view,
  data,
  names,
  specialtyTitle,
  goto
}: {
  readonly view: TeamWeekView;
  readonly data: WeeklyData;
  readonly issues: readonly WeeklyIssue[];
  readonly names: Readonly<Record<string, string>>;
  readonly specialtyTitle: string;
  readonly goto: (section: WeeklySectionKey | "info", rowId: string | null) => void;
}): React.ReactElement => {
  const b = view.bddk;
  const m = Number(view.month.slice(5));
  const sec = data.sections;
  const barGroups = (data.bddkGroups ?? []).map((g) => ({
    label: g.code,
    primary: g.thThang,
    secondary: g.kh
  }));
  const scdxTotal = view.scdx.total ?? 0;
  const scdxDat = view.scdx.dat ?? 0;
  const scdxChuaDat = view.scdx.chuaDat ?? 0;
  const scdxTheoDoi = view.scdx.theoDoi ?? 0;
  const scdxOther = Math.max(0, scdxTotal - scdxDat - scdxChuaDat - scdxTheoDoi);

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <V10KpiCard
          deltaLabel={b.pace.label}
          deltaTone={b.pace.tone === "good" ? "positive" : b.pace.tone === "warn" ? "warning" : "danger"}
          icon="chart"
          index={0}
          label={`BDĐK tháng ${m}`}
          sparkline={view.weeksInMonth.map((w) => w.pct ?? 0)}
          subValue={`${vn(b.th, 0)}/${vn(b.kh, 0)} WO`}
          value={`${vn(b.pct)}%`}
        />
        <V10KpiCard
          deltaLabel={view.scdx.total === null ? "Chưa nhập số" : `${scdxDat}/${scdxTotal} đạt`}
          deltaTone={scdxChuaDat > 0 ? "warning" : "positive"}
          icon="check"
          index={1}
          label="SCĐX đạt tuần"
          sparkline={view.scdxTrend.map((w) => w.dat)}
          subValue={scdxTheoDoi ? `${scdxTheoDoi} theo dõi` : undefined}
          value={view.scdx.pct === null ? "—" : `${vn(view.scdx.pct)}%`}
        />
        <V10KpiCard
          deltaLabel={view.notOk.length ? "Cần xử lý" : "Không có K.Đạt"}
          deltaTone={view.notOk.length ? "danger" : "positive"}
          icon="workorder"
          index={2}
          label="SCĐX chưa đạt"
          value={`${view.notOk.length}`}
        />
        <V10KpiCard
          deltaLabel={view.backlog.old.length ? `${view.backlog.old.length} mục > 1 tháng` : "Kiểm soát tốt"}
          deltaTone={view.backlog.open.length > 3 ? "warning" : "positive"}
          icon="list"
          index={3}
          label="Tồn đọng BDĐK"
          value={`${view.backlog.open.length} mục`}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <V10RoundedBarChart
          className="xl:col-span-7"
          points={
            barGroups.length
              ? barGroups
              : view.year.months.map((mo) => ({ label: `T${Number(mo.thang.slice(-2)) || mo.thang}`, primary: mo.th, secondary: mo.kh }))
          }
          primaryLabel="Thực hiện"
          secondaryLabel="Kế hoạch"
          subtitle={barGroups.length ? "So sánh Kế hoạch và Thực hiện tháng theo từng Tổ chuyên môn" : "Thực hiện vs Kế hoạch theo tháng"}
          title={barGroups.length ? "BDĐK theo Tổ chuyên môn" : "BDĐK theo tháng"}
        />
        <V10DonutCard
          className="xl:col-span-5"
          slices={[
            { name: "Đạt", value: scdxDat, color: "#10b981" },
            { name: "Theo dõi / đang xử lý", value: scdxTheoDoi + scdxOther, color: "#f59e0b" },
            { name: "Chưa đạt", value: scdxChuaDat, color: "#ef4444" }
          ]}
          subtitle="Tỷ lệ xử lý sự cố đột xuất trong tuần"
          title="Phân bổ kết quả SCĐX"
          totalLabel="Tổng SCĐX"
          totalValue={scdxTotal}
        />
      </div>

      <div className="v10-card flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-xs text-[var(--text-muted)]">
        <span>
          <b className="text-[var(--foreground)]">Chưa thực hiện:</b> {vn(b.notDone, 0)} WO
        </span>
        <span>
          <b className="text-[var(--foreground)]">Ngày làm việc còn lại:</b> {b.workDaysLeft ?? "—"}
        </span>
        <span>
          <b className="text-[var(--foreground)]">Thực hiện tuần này:</b> {b.weekDone ?? "—"}
        </span>
        {b.expected !== null ? (
          <span>
            <b className="text-[var(--foreground)]">Nhịp đều kỳ vọng:</b> {vn(b.expected)}%
          </span>
        ) : null}
        <span>
          <b className="text-[var(--foreground)]">Biến động tuần:</b>{" "}
          {view.hasPrev
            ? `${view.changes.moi} mới · ${view.changes.cap_nhat} cập nhật · ${view.changes.khong_doi} không đổi${view.changes.dropped ? ` · ${view.changes.dropped} đã bỏ` : ""}`
            : "Chưa có dữ liệu tuần trước theo ID"}
        </span>
      </div>

      <div className={s.row2}>
        <Box aside={`${view.attention.length} việc · bấm để mở mục`} title="Cần chú ý">
          <AttentionList goto={goto} items={view.attention} />
        </Box>
        <div className={s.stack}>
          <Box aside="vạch đen: nhịp đều" no={1} title="BDĐK theo tuần trong tháng">
            <div className={s.mrow}>
              <span>Lũy kế tháng {m}</span>
              <Meter label={`Lũy kế ${vn(b.pct)}%`} marker={b.expected} pct={b.pct} />
              <span className={s.mv}>{vn(b.pct)}%</span>
            </div>
            <table className={s.t}>
              <thead>
                <tr>
                  <th>Tuần</th>
                  <th className={s.r}>Thực hiện</th>
                  <th className={s.r}>Lũy kế</th>
                  <th className={s.r}>% KH</th>
                </tr>
              </thead>
              <tbody>
                {view.weeksInMonth.map((w) => (
                  <tr key={w.week}>
                    <td>{weekLabel(w.week)}</td>
                    <td className={s.r}>{w.done}</td>
                    <td className={s.r}>{w.cum}</td>
                    <td className={s.r}>{vn(w.pct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.bddkGroups?.length ? (
              <div className="mt-3">
                <div className={`${s.mut} ${s.sm} mb-1 font-semibold`}>Chi tiết theo Tổ chuyên môn</div>
                <table className={s.t}>
                  <thead>
                    <tr>
                      <th>Tổ</th>
                      <th className={s.r}>Tuần</th>
                      <th className={s.r}>TH / KH</th>
                      <th className={s.r}>%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.bddkGroups.map((g) => (
                      <tr key={g.code}>
                        <td>
                          <b>{g.code}</b>
                        </td>
                        <td className={s.r}>{g.thTuan}</td>
                        <td className={s.r}>
                          {g.thThang}/{g.kh}
                        </td>
                        <td className={s.r}>{g.kh > 0 ? `${vn(pctOf(g.thThang, g.kh))}%` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </Box>
          <Box aside="tuần đang xem tô xanh" no={4} title="SCĐX theo tuần">
            {view.scdxTrend.length ? (
              <>
                <Columns
                  items={view.scdxTrend.map((w) => ({
                    key: w.week,
                    label: weekShort(w.week),
                    value: w.total,
                    current: w.week === view.week,
                    title: `Tuần ${w.week.slice(6)}: ${w.total} hạng mục · đạt ${w.dat} · chưa đạt ${w.chuaDat} · theo dõi ${w.theoDoi}`
                  }))}
                  label={`SCĐX ${view.scdxTrend.length} tuần`}
                />
                <TableView>
                  <table className={s.t}>
                    <thead>
                      <tr>
                        <th>Tuần</th>
                        <th className={s.r}>Tổng</th>
                        <th className={s.r}>Đạt</th>
                        <th className={s.r}>Chưa đạt</th>
                        <th className={s.r}>Theo dõi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {view.scdxTrend.map((w) => (
                        <tr key={w.week}>
                          <td>{weekShort(w.week)}</td>
                          <td className={s.r}>{w.total}</td>
                          <td className={s.r}>{w.dat}</td>
                          <td className={s.r}>{w.chuaDat}</td>
                          <td className={s.r}>{w.theoDoi}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableView>
              </>
            ) : (
              <p className={`${s.mut} ${s.sm}`}>Chưa có số SCĐX.</p>
            )}
          </Box>
        </div>
      </div>

      <div className={s.row3}>
        <Box aside={`${vn(view.year.pct)}% · ${vn(view.year.th, 0)}/${vn(view.year.kh, 0)} WO`} no={2} title="Lũy kế năm BDĐK">
          <LineMini
            label="Đường % hoàn thành BDĐK theo tháng đã chốt"
            points={view.year.months.filter((x) => x.thang < view.month).map((x) => ({ x: x.thang.slice(5), y: x.pct }))}
          />
          <p className={`${s.mut} ${s.sm}`} style={{ margin: "4px 0 0" }}>
            Tháng {m} đang thực hiện ({vn(b.pct)}%), chưa vẽ vào đường.
          </p>
          <TableView>
            <table className={s.t}>
              <thead>
                <tr>
                  <th>Tháng</th>
                  <th className={s.r}>KH</th>
                  <th className={s.r}>TH</th>
                  <th className={s.r}>%</th>
                </tr>
              </thead>
              <tbody>
                {view.year.months.map((x) => (
                  <tr key={x.thang}>
                    <td>{`${x.thang.slice(5)}/${x.thang.slice(0, 4)}`}</td>
                    <td className={s.r}>{vn(x.kh, 0)}</td>
                    <td className={s.r}>{vn(x.th, 0)}</td>
                    <td className={s.r}>{vn(x.pct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableView>
        </Box>
        <Box aside={`${view.backlog.open.length} mục`} no={3} title="Tồn đọng BDĐK">
          {view.backlog.byReason.length ? <HBars rows={view.backlog.byReason} unit="mục" /> : <ToneBadge tone="good">Không còn mục tồn đọng</ToneBadge>}
          <ul className={`${s.issues} ${s.scrollBox}`}>
            {view.backlog.open.map((r) => (
              <li key={r.id}>
                <button className={s.linkBtn} onClick={() => goto("pm_backlog", r.id)} type="button">
                  {r.v.month ? `${r.v.month.slice(5)}/${r.v.month.slice(0, 4)}` : ""} · {r.v.wo_tag}
                </button>{" "}
                <span className={s.mut}>{r.v.reason}</span>
              </li>
            ))}
          </ul>
        </Box>
        <Box aside={`${sec.targets.length} mục`} no={6} title="Công việc theo KHMT">
          {sec.targets.map((r) => (
            <div className={s.mrow} key={r.id}>
              <span title={r.v.requirement}>{r.v.item}</span>
              {r.pct === null ? <span className={s.mut}>Thường xuyên</span> : <Meter label={`${r.v.item} ${r.pct}%`} pct={r.pct} />}
              <span className={s.mv}>
                {r.pct === null ? "TX" : `${r.pct}%${r.pct > 100 ? " ▲" : ""}`}
              </span>
            </div>
          ))}
          {!sec.targets.length ? <p className={`${s.mut} ${s.sm}`}>Không có.</p> : null}
        </Box>
      </div>

      <div className={s.row2}>
        <Box aside={`${view.notOk.length} chưa đạt · ${view.follow.length} theo dõi / xử lý`} no={4} title="Sửa chữa đột xuất">
          <RowList names={names} rows={sec.corrective} section="corrective" title={(r) => [r.v.item_tag, r.v.content].filter(Boolean).join(" · ")} view={view} />
        </Box>
        <div className={s.stack}>
          <Box no={5} title="Công việc phát sinh">
            <RowList names={names} rows={sec.adhoc} section="adhoc" title={(r) => r.v.item} view={view} />
          </Box>
          <Box no="5b" title="Công việc khác (họp, học tập, hội nghị)">
            {sec.other.length ? (
              <ul className={s.issues}>
                {sec.other.map((r) => (
                  <li key={r.id}>
                    <b>{r.v.category}</b> · {r.v.content} <span className={s.mut}>{[fmtDate(r.v.start_date), fmtDate(r.v.end_date)].filter(Boolean).join(" → ")}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={`${s.mut} ${s.sm}`}>Không có.</p>
            )}
          </Box>
        </div>
      </div>

      <Box aside={`${sec.projects.length} việc`} no={7} title="Dự án dài hạn, cải tiến, cải tạo, BDTT">
        {sec.projects.length ? (
          <div className={s.projects}>
            {sec.projects.map((r) => (
              <article className={s.proj} key={r.id}>
                {/^https:\/\//.test(r.v.photo_link ?? "") ? (
                  // eslint-disable-next-line @next/next/no-img-element -- ảnh ngoài do đội dán link (Drive), không qua next/image
                  <img alt={`Ảnh: ${r.v.title}`} loading="lazy" referrerPolicy="no-referrer" src={r.v.photo_link} />
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">{r.v.category || "Khác"}</Badge>
                  {r.v.to_workshop === "x" ? <Badge tone="info">Lên Xưởng</Badge> : null}
                </div>
                <b>{r.v.title}</b>
                <div className="flex items-center gap-3">
                  <span className={s.big}>{r.pct === null ? "—" : `${vn(r.pct, 0)}%`}</span>
                  <div className="flex-1">
                    <Meter label={`${r.v.title} ${r.pct ?? 0}%`} pct={r.pct ?? 0} />
                  </div>
                </div>
                <span className={`${s.sm} ${s.pre}`}>{r.v.status_note}</span>
                <span className={`${s.mut} ${s.sm}`}>{personText(r.v.owner ?? "", names)}</span>
              </article>
            ))}
          </div>
        ) : (
          <p className={`${s.mut} ${s.sm}`}>Không có.</p>
        )}
      </Box>

      <Box aside={`${sec.specialty.length} mục`} no={8} title={specialtyTitle}>
        {sec.specialty.length ? (
          <div className={s.scroll}>
            <table className={s.t}>
              <thead>
                <tr>
                  <th>Hệ thống</th>
                  <th>Thiết bị</th>
                  <th>Tình trạng</th>
                  <th>Xử lý hiện tại</th>
                  <th>Tồn</th>
                </tr>
              </thead>
              <tbody>
                {sec.specialty.map((r) => {
                  const age = ageLabel(r.v.date ?? "", view.week);
                  return (
                    <tr key={r.id}>
                      <td>{r.v.system}</td>
                      <td>{r.v.equipment}</td>
                      <td className={s.pre}>{r.v.condition}</td>
                      <td className={s.pre}>{r.v.current_action}</td>
                      <td className={s.nw}>{age ? <Badge tone={age.days >= 365 ? "danger" : "neutral"}>{`${r.v.origin || "Tồn đọng"} ${age.label}`}</Badge> : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={`${s.mut} ${s.sm}`}>Không có.</p>
        )}
      </Box>

      <div className={s.row2}>
        <Box aside={`${sec.next_week.length} việc`} no={9} title="Kế hoạch tuần tới">
          {sec.next_week.length ? (
            <ul className={s.issues}>
              {sec.next_week.map((r) => (
                <li key={r.id}>
                  <b className={s.pre}>{r.v.content}</b>{" "}
                  <span className={`${s.mut} ${s.sm}`}>
                    {personText(r.v.owner ?? "", names)}
                    {r.v.timing ? ` · ${r.v.timing}` : ""}
                    {r.v.repeat === "x" ? " · hằng tuần" : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={`${s.mut} ${s.sm}`}>Chưa có.</p>
          )}
          {data.nextWeekLeaves?.length ? (
            <div className="v10-subcard mt-3 p-3 text-[12.5px]">
              <div className="font-semibold">Nhân sự nghỉ phép tuần tới (tự kéo từ Kế hoạch nghỉ phép)</div>
              <ul className="mt-1 list-disc pl-4 text-[var(--text-muted)]">
                {data.nextWeekLeaves.map((lv) => (
                  <li key={lv.employeeId}>{lv.summary}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </Box>
        <Box id="wr-proposal" no={10} title="Nhận xét, đề xuất của Đội trưởng">
          <p className={s.pre} style={{ margin: "0 0 8px" }}>
            {data.info.comment || <span className={s.mut}>Chưa có nhận xét.</span>}
          </p>
          {data.info.proposal ? (
            <div>
              <b className={s.sm}>Đề xuất</b> {data.info.proposalToWorkshop ? <Badge tone="info">Lên Xưởng</Badge> : null}
              <p className={`${s.sm} ${s.pre}`}>{data.info.proposal}</p>
            </div>
          ) : null}
        </Box>
      </div>
    </>
  );
};

const RowList = ({
  rows,
  section,
  title,
  view,
  names
}: {
  readonly rows: readonly WeeklyRow[];
  readonly section: WeeklySectionKey;
  readonly title: (row: WeeklyRow) => string;
  readonly view: TeamWeekView;
  readonly names: Readonly<Record<string, string>>;
}): React.ReactElement =>
  rows.length ? (
    <ul className={s.issues}>
      {rows.map((r) => {
        const change = rowChangeOf(view, section, r.id);
        return (
          <li key={r.id}>
            <div className="flex flex-wrap items-center gap-2">
              <b>{title(r)}</b>
              {r.v.result ? <ToneBadge tone={r.v.result === "Chưa đạt" ? "crit" : r.v.result === "Đạt" ? "good" : "warn"}>{r.v.result}</ToneBadge> : null}
              {change && change !== "khong_doi" ? <Badge tone={CHANGE_TONE[change]}>{CHANGE_LABEL[change]}</Badge> : null}
              <span className={`${s.mut} ${s.sm}`}>
                <PctCell value={r.pct} />
              </span>
            </div>
            {r.v.status_note ? <div className={`${s.sm} ${s.pre}`}>{r.v.status_note}</div> : null}
            {r.v.owner ? <div className={`${s.mut} ${s.sm}`}>{personText(r.v.owner, names)}</div> : null}
          </li>
        );
      })}
    </ul>
  ) : (
    <p className={`${s.mut} ${s.sm}`}>Không có.</p>
  );

/** Mỗi sự cố hiển thị đầy đủ trường dữ liệu mà không cần kéo bảng ngang. */
const CorrectiveCards = ({ rows, view, names }: {
  readonly rows: readonly WeeklyRow[];
  readonly view: TeamWeekView;
  readonly names: Readonly<Record<string, string>>;
}): React.ReactElement => (
  <div className={s.correctiveCards}>
    {rows.map((r, index) => {
      const change = rowChangeOf(view, "corrective", r.id);
      const cause = r.v.cause || r.v.root_cause || r.v.nguyen_nhan;
      const result = r.v.result || "Chưa cập nhật";
      const fields = [
        ["Sự cố / yêu cầu", r.v.content],
        ["Nguyên nhân", cause],
        ["Xử lý", r.v.status_note],
        ["Kết quả xử lý", r.v.resolution || r.v.result_note || r.v.result],
        ["Khu vực", r.v.area],
        ["Phụ trách", personText(r.v.owner ?? "", names)],
        ["Bắt đầu", fmtDate(r.v.start_date)],
        ["Kết thúc / hạn", fmtDate(r.v.end_date)],
        ["Ghi chú", r.v.note]
      ];
      return (
        <article className={s.correctiveCard} id={rowAnchor("corrective", r.id)} key={r.id}>
          <header className={s.correctiveHeader}>
            <div className="min-w-0">
              <span className={s.correctiveIndex}>{index + 1}</span>
              <strong className="break-words text-base">{r.v.item_tag || "Hạng mục"}</strong>
              <span className={s.correctiveWo}>WO {r.v.wo || "—"}</span>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {change ? <Badge tone={CHANGE_TONE[change]}>{CHANGE_LABEL[change]}</Badge> : null}
              <ToneBadge tone={result === "Đạt" ? "good" : result === "Chưa đạt" ? "crit" : "warn"}>{result}</ToneBadge>
              <span className="font-semibold tabular-nums"><PctCell value={r.pct} /></span>
              {r.pct !== null ? <div className={s.correctiveMeter}><Meter label={`Tiến độ ${r.pct}%`} pct={r.pct} /></div> : null}
            </div>
          </header>
          <dl className={s.correctiveDetails}>
            {fields.map(([label, value], i) => (
              <div className={i < 4 ? s.correctiveNarrative : s.correctiveMeta} key={label}>
                <dt>{label}</dt><dd>{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </article>
      );
    })}
  </div>
);

const TeamDetail = ({
  data,
  issues,
  view,
  names,
  specialtyTitle
}: {
  readonly data: WeeklyData;
  readonly issues: readonly WeeklyIssue[];
  readonly view: TeamWeekView;
  readonly names: Readonly<Record<string, string>>;
  readonly specialtyTitle: string;
}): React.ReactElement => {
  const i = data.info;
  const blocking = issues.filter((x) => x.level === "error");
  const warns = issues.filter((x) => x.level === "warn");
  return (
    <>
      <section className={s.card} id="wr-info">
        <div className={s.ch}>
          <h3>
            Số liệu tuần &amp; kiểm tra trước khi gửi
          </h3>
          {blocking.length ? <Badge tone="danger">{blocking.length} lỗi chặn gửi</Badge> : <ToneBadge tone="good">Không có lỗi chặn</ToneBadge>}
        </div>
        <div className={s.scroll}>
          <table className={s.t}>
            <tbody>
              <tr>
                <th>Ngày chốt</th>
                <td>{fmtDate(i.cutoffDate) || "—"}</td>
                <th>KH BDĐK tháng</th>
                <td className={s.r}>{i.pmPlanned ?? "—"}</td>
                <th>TH lũy kế</th>
                <td className={s.r}>{i.pmDone ?? "—"}</td>
              </tr>
              <tr>
                <th>SCĐX tuần</th>
                <td className={s.r}>{i.cmTotal ?? "—"}</td>
                <th>Đạt / Chưa đạt / Theo dõi</th>
                <td className={s.r}>
                  {i.cmPassed ?? "—"} / {i.cmFailed ?? "—"} / {i.cmMonitoring ?? "—"}
                </td>
                <th>Ngày làm việc còn lại</th>
                <td className={s.r}>{view.bddk.workDaysLeft ?? "—"}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {issues.length ? (
          <ul aria-label="Lỗi và lưu ý từ sheet" className={s.issues}>
            {[...blocking, ...warns].map((x, k) => (
              <li key={k}>
                <ToneBadge tone={x.level === "error" ? "crit" : "warn"}>{x.level === "error" ? "Lỗi" : "Lưu ý"}</ToneBadge>{" "}
                <b>
                  {x.tab}
                  {x.row ? ` · hàng ${x.row}` : ""}
                  {x.col ? ` · ${x.col}` : ""}
                </b>
                : {x.msg}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      {WEEKLY_SECTIONS.map((spec) => {
        const rows = data.sections[spec.key] ?? [];
        const cols = WEEKLY_DETAIL_COLUMNS[spec.key];
        const showChange = spec.key !== "next_week" && spec.key !== "other" && spec.key !== "pm_monthly";
        return (
          <Box id={rowAnchor(spec.key, "")} aside={`${rows.length} dòng`} key={spec.key} no={spec.no} title={spec.key === "specialty" ? specialtyTitle : spec.key === "pm_monthly" && "pmWeekDone" in data.info ? "BDĐK tổng đội" : spec.title}>
            {rows.length ? spec.key === "corrective" ? (
              <CorrectiveCards rows={rows} view={view} names={names} />
            ) : (
              <div className={s.scroll}>
                <table className={s.t}>
                  <thead>
                    <tr>
                      <th className={s.r}>STT</th>
                      {cols.map(([, label]) => (
                        <th key={label}>{label}</th>
                      ))}
                      {showChange ? <th>So tuần trước</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, idx) => {
                      const change = showChange ? rowChangeOf(view, spec.key, r.id) : undefined;
                      return (
                        <tr id={rowAnchor(spec.key, r.id)} key={r.id}>
                          <td className={s.r} title={r.id}>{idx + 1}</td>
                          {cols.map(([key]) => (
                            <td
                              className={
                                key === "progress" || key === "pct" || key === "planned" || key === "accumulated" || key === "done"
                                  ? s.r
                                  : DATE_COLS.has(key)
                                    ? s.nw
                                    : LONG_COLS.has(key)
                                      ? `${s.pre} ${s.long}`
                                      : s.pre
                              }
                              key={key}
                            >
                              {key === "pct" || key === "progress" ? (
                                <PctCell value={r.pct} />
                              ) : key === "owner" ? (
                                personText(r.v.owner ?? "", names)
                              ) : DATE_COLS.has(key) ? (
                                fmtDate(r.v[key])
                              ) : key === "month" && r.v.month ? (
                                `${r.v.month.slice(5)}/${r.v.month.slice(0, 4)}`
                              ) : r.v[key] === "x" ? (
                                "✓"
                              ) : (
                                r.v[key]
                              )}
                            </td>
                          ))}
                          {showChange ? <td>{change ? <Badge tone={CHANGE_TONE[change]}>{CHANGE_LABEL[change]}</Badge> : null}</td> : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className={`${s.mut} ${s.sm}`}>Không có.</p>
            )}
            {spec.key === "next_week" && data.nextWeekLeaves?.length ? (
              <div className="v10-subcard mt-3 p-3 text-[12.5px]">
                <div className="font-semibold">Nhân sự nghỉ phép tuần tới (tự kéo từ Kế hoạch nghỉ phép)</div>
                <ul className="mt-1 list-disc pl-4 text-[var(--text-muted)]">
                  {data.nextWeekLeaves.map((lv) => (
                    <li key={lv.employeeId}>{lv.summary}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Box>
        );
      })}
      <Box id="wr-proposal" no={10} title="Nhận xét, đề xuất của Đội trưởng">
        <p className={s.pre} style={{ margin: "0 0 8px" }}>
          {data.info.comment || <span className={s.mut}>Chưa có nhận xét.</span>}
        </p>
        {data.info.proposal ? (
          <div>
            <b className={s.sm}>Đề xuất</b> {data.info.proposalToWorkshop ? <Badge tone="info">Lên Xưởng</Badge> : null}
            <p className={`${s.sm} ${s.pre}`}>{data.info.proposal}</p>
          </div>
        ) : null}
      </Box>
    </>
  );
};
