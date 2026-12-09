"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, EmptyState } from "@/components/ui";
import { fetchJson, PromptDialog, Toast, useToast, type PromptRequest } from "@/components/xuong/leave/shared";
import { rowChangeOf, type AttentionItem, type RowChange, type TeamWeekView } from "@/lib/xuong/weekly/compute";
import { WEEKLY_SECTIONS, type WeeklySectionKey } from "@/lib/xuong/weekly/template";
import type { WeeklyData, WeeklyIssue, WeeklyRow } from "@/lib/xuong/weekly/types";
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
  SectionNo,
  TableView,
  ToneBadge,
  vn,
  weekShort,
  WeeklyStatusBadge
} from "./parts";
import s from "./weekly.module.css";

type Mode = "dash" | "detail";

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
const DETAIL_COLUMNS: Readonly<Record<WeeklySectionKey, readonly (readonly [string, string])[]>> = {
  bddk: [["thang", "Tháng"], ["to_chuyen_mon", "Hạng mục"], ["to", "Tổ"], ["ke_hoach", "KH"], ["thuc_hien", "TH"], ["tuan", "Tuần"], ["ly_do", "Lý do chưa thực hiện"]],
  ton_dong: [["thang", "Tháng"], ["wo_tagname", "WO / tagname"], ["ly_do", "Lý do"], ["huong_xu_ly", "Hướng xử lý"], ["phu_trach", "Phụ trách"], ["da_xu_ly", "Đã xử lý"]],
  scdx: [["hang_muc_tag", "Hạng mục / tag"], ["wo", "WO"], ["noi_dung", "Nội dung"], ["khu_vuc", "Khu vực"], ["bat_dau", "Bắt đầu"], ["ket_thuc", "Kết thúc"], ["ket_qua", "Kết quả"], ["tien_do", "%"], ["tinh_hinh", "Tình hình"], ["phu_trach", "Phụ trách"], ["ghi_chu", "Ghi chú"]],
  phat_sinh: [["hang_muc", "Hạng mục"], ["wo", "WO"], ["noi_dung", "Nội dung"], ["bat_dau", "Bắt đầu"], ["ket_thuc", "Kết thúc"], ["tien_do", "%"], ["tinh_hinh", "Tình hình"], ["phu_trach", "Phụ trách"], ["ghi_chu", "Ghi chú"]],
  khac: [["loai", "Loại"], ["noi_dung", "Nội dung"], ["bat_dau", "Bắt đầu"], ["ket_thuc", "Kết thúc"], ["tien_do", "%"], ["tinh_hinh", "Tình hình"], ["phu_trach", "Phụ trách"]],
  khmt: [["hang_muc", "Hạng mục"], ["noi_dung_yeu_cau", "Yêu cầu"], ["ke_hoach", "KH"], ["tich_luy", "Tích lũy"], ["don_vi", "Đơn vị"], ["ket_thuc", "Thời hạn"], ["pct", "%"], ["tinh_hinh", "Tình hình"], ["phu_trach", "Phụ trách"]],
  du_an: [["loai", "Loại"], ["ten_cong_viec", "Tên công việc"], ["noi_dung", "Nội dung"], ["moc", "Mốc"], ["tien_do", "%"], ["tinh_hinh", "Tình hình"], ["phu_trach", "Phụ trách"], ["len_xuong", "Lên Xưởng"]],
  chuyen_nganh: [["he_thong", "Hệ thống"], ["ton_dong_phat_sinh", "Loại"], ["thiet_bi", "Thiết bị"], ["wo", "WO"], ["tinh_trang", "Tình trạng"], ["ngay", "Từ ngày"], ["xu_ly_hien_tai", "Xử lý hiện tại"], ["giai_phap", "Giải pháp"], ["du_kien", "Dự kiến"], ["mua_sam", "Mua sắm"], ["tien_do", "%"], ["phu_trach", "Phụ trách"]],
  tuan_toi: [["noi_dung", "Nội dung"], ["phu_trach", "Phụ trách"], ["thoi_gian", "Thời gian"], ["lap_lai", "Lặp lại"]]
};

const DATE_COLS = new Set(["bat_dau", "ket_thuc", "ngay"]);
const LONG_COLS = new Set(["noi_dung", "tinh_hinh", "ly_do", "huong_xu_ly", "noi_dung_yeu_cau", "tinh_trang", "xu_ly_hien_tai", "giai_phap", "ghi_chu"]);

export const WeeklyTeamTab = ({
  unitId,
  week,
  onChange
}: {
  readonly unitId: string | null;
  readonly week: string | null;
  readonly onChange: (patch: { readonly donVi?: string; readonly tuan?: string }) => void;
}): React.ReactElement => {
  const [state, setState] = useState<{ status: "loading" } | { status: "error"; error: string } | { status: "ready"; data: WeeklyTeamResponse }>({ status: "loading" });
  const [mode, setMode] = useState<Mode>("dash");
  const [busy, setBusy] = useState(false);
  const [prompt, setPrompt] = useState<PromptRequest | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  const load = useCallback(async () => {
    const q = new URLSearchParams();
    if (unitId) q.set("donVi", unitId);
    if (week) q.set("tuan", week);
    const result = await fetchJson<WeeklyTeamResponse>(`/api/xuong/bao-cao-tuan?${q.toString()}`);
    setState(result.ok ? { status: "ready", data: result.data } : { status: "error", error: result.error });
  }, [unitId, week]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  useEffect(() => {
    if (!flash) return;
    const el = document.getElementById(flash);
    if (el) {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      el.classList.add(s.flash);
      const t = window.setTimeout(() => el.classList.remove(s.flash), 2400);
      return () => window.clearTimeout(t);
    }
  }, [flash, mode]);

  if (state.status === "loading") return <Loading />;
  if (state.status === "error") return <Alert tone="danger">{state.error}</Alert>;
  const d = state.data;
  const report = d.report;
  const view = d.view;
  const editable = !report || report.status === "nhap" || report.status === "tra_lai";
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

  const act = async (action: "gui" | "nhan" | "tra_lai", lyDo = ""): Promise<void> => {
    setBusy(true);
    const result = await fetchJson<{ ok: true }>("/api/xuong/bao-cao-tuan/hanh-dong", {
      method: "POST",
      body: JSON.stringify({ donVi: d.unitId, tuan: d.week, action, lyDo })
    });
    setBusy(false);
    toast.show(result.ok ? (action === "gui" ? "Đã gửi Quản đốc" : action === "nhan" ? "Đã nhận báo cáo" : "Đã trả lại Đội trưởng") : result.error);
    if (result.ok) await load();
  };

  const goto = (section: WeeklySectionKey | "info", rowId: string | null): void => {
    setMode("detail");
    setFlash(section === "info" || !rowId ? "wr-info" : rowAnchor(section, rowId));
  };

  const blocking = d.issues.filter((i) => i.level === "loi").length;
  const actions = (
    <div className={`${s.acts} ${s.noPrint}`}>
      {d.permissions.sync && editable ? (
        <>
          <Button disabled={busy || !d.source.configured} onClick={() => void sync()} size="sm" title={d.source.configured ? "Đọc lại Google Sheet của đội" : "Đội chưa gắn Google Sheet"} variant="secondary">
            Đồng bộ
          </Button>
          <Button disabled={busy} onClick={() => fileRef.current?.click()} size="sm" variant="secondary">
            Tải file .xlsx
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
      {d.permissions.send && editable && report ? (
        <Button
          disabled={busy || blocking > 0}
          onClick={() =>
            setPrompt({
              title: "Gửi Quản đốc?",
              description: `Gửi báo cáo ${weekLabel(d.week)}. Sau khi gửi, báo cáo bị khóa (đồng bộ sheet không đổi bản đã gửi).`,
              confirmLabel: "Gửi",
              needText: false,
              onConfirm: () => void act("gui")
            })
          }
          size="sm"
          title={blocking ? `Còn ${blocking} lỗi chặn gửi` : undefined}
        >
          Gửi Quản đốc
        </Button>
      ) : null}
      {d.permissions.receive && report?.status === "da_gui" ? (
        <Button disabled={busy} onClick={() => void act("nhan")} size="sm">
          Đã nhận
        </Button>
      ) : null}
      {d.permissions.receive && (report?.status === "da_gui" || report?.status === "da_nhan") ? (
        <Button
          disabled={busy}
          onClick={() =>
            setPrompt({
              title: "Trả lại Đội trưởng",
              description: "Ghi điều cần sửa. Đội sửa trên Google Sheet, đồng bộ rồi gửi lại.",
              confirmLabel: "Trả lại",
              needText: true,
              placeholder: "Lý do trả lại",
              danger: true,
              onConfirm: (text) => void act("tra_lai", text)
            })
          }
          size="sm"
          variant="danger"
        >
          Trả lại
        </Button>
      ) : null}
      <Button onClick={() => window.print()} size="sm" variant="secondary">
        In
      </Button>
    </div>
  );

  const bar = (
    <div className={`flex flex-wrap items-center gap-2 ${s.noPrint}`}>
      {d.teams.length > 1 ? (
        <div aria-label="Chọn đội" className="flex flex-wrap gap-1" role="group">
          {d.teams.map((t) => (
            <Button aria-pressed={t.id === d.unitId} key={t.id} onClick={() => onChange({ donVi: t.id })} size="sm" variant={t.id === d.unitId ? "primary" : "secondary"}>
              {t.shortName}
            </Button>
          ))}
        </div>
      ) : (
        <b>{teamName}</b>
      )}
      <label className="flex w-full items-center gap-2 text-sm font-semibold sm:w-auto">
        <span className="whitespace-nowrap">Tuần</span>
        <select
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-base"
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
      {report ? (
        <div aria-label="Chế độ xem" className="flex gap-1" role="group">
          <Button aria-pressed={mode === "dash"} onClick={() => setMode("dash")} size="sm" variant={mode === "dash" ? "primary" : "secondary"}>
            Tổng quan
          </Button>
          <Button aria-pressed={mode === "detail"} onClick={() => setMode("detail")} size="sm" variant={mode === "detail" ? "primary" : "secondary"}>
            Chi tiết
          </Button>
        </div>
      ) : null}
    </div>
  );

  const notes = (
    <>
      {report?.status === "tra_lai" && report.returnReason ? <Alert tone="danger">Quản đốc trả lại: {report.returnReason}</Alert> : null}
      {report?.frozen ? (
        <Alert tone="info">
          Đang xem bản đã chốt khi gửi lúc {fmtDateTime(report.sentAt)}. Đồng bộ sheet sau đó không làm đổi bản này. Muốn sửa: Quản đốc trả lại.
        </Alert>
      ) : null}
      {d.permissions.sync && editable && !d.source.configured ? (
        <Alert tone="warning">
          Đội chưa gắn Google Sheet. Quản trị nhập link sheet ở tab Nguồn dữ liệu; trong lúc chờ, tải file .xlsx cùng mẫu (Google Sheet → Tệp → Tải xuống → .xlsx).
        </Alert>
      ) : null}
    </>
  );

  if (!report || !d.data || !view) {
    return (
      <div className={s.dash}>
        {bar}
        <div className={s.band}>
          <div>
            <div className={s.eyebrow}>
              {teamName} · {weekLabel(d.week)} <WeeklyStatusBadge status={null} />
            </div>
            <h2 className={s.headline}>Tuần này chưa có báo cáo</h2>
            <div className={s.subline}>
              Đội cập nhật Google Sheet theo mẫu chung (ô <code>tuan</code> = {d.week}), rồi bấm Đồng bộ. Hạn gửi {fmtDateTime(d.deadline)}.
            </div>
          </div>
          {actions}
        </div>
        {notes}
        {d.history.length ? <HistoryBox data={d} onPick={(w) => onChange({ tuan: w })} /> : <EmptyState description="Chưa có tuần nào được đồng bộ." title="Chưa có lịch sử" />}
        <Toast message={toast.message} />
      </div>
    );
  }

  return (
    <div className={s.dash}>
      {bar}
      <div className={s.band}>
        <div>
          <div className={s.eyebrow}>
            {teamName} · {weekLabel(d.week)} <WeeklyStatusBadge status={report.status} />
            {blocking ? <Badge tone="danger">{blocking} lỗi chặn gửi</Badge> : null}
          </div>
          <h2 className={s.headline}>{view.headline}</h2>
          <div className={s.subline}>
            {view.subline} ·{" "}
            {report.sentAt
              ? `gửi ${fmtDateTime(report.sentAt)}${report.lateMinutes ? ` · trễ ${report.lateMinutes} phút` : ""}`
              : `hạn gửi ${fmtDateTime(d.deadline)}`}
            {report.syncedAt ? ` · đồng bộ ${fmtDateTime(report.syncedAt)}` : ""}
          </div>
        </div>
        {actions}
      </div>
      {notes}
      {mode === "dash" ? (
        <TeamDashboard data={d.data} goto={goto} issues={d.issues} names={d.names} specialtyTitle={d.specialtyTitle} view={view} />
      ) : (
        <TeamDetail data={d.data} issues={d.issues} names={d.names} specialtyTitle={d.specialtyTitle} view={view} />
      )}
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
  const delta = (cur: number | null, prev: number | null, unit: string, lowerIsBetter = false): React.ReactElement | null => {
    if (cur === null || prev === null) return null;
    const diff = Math.round((cur - prev) * 10) / 10;
    if (diff === 0) return <span className={`${s.mut} ${s.sm}`}>= tuần trước</span>;
    const good = lowerIsBetter ? diff < 0 : diff > 0;
    return <ToneBadge tone={good ? "good" : "crit"}>{`${diff > 0 ? "▲" : "▼"} ${vn(Math.abs(diff))}${unit} so tuần trước`}</ToneBadge>;
  };
  return (
    <>
      <div className={s.row1}>
        <div className={s.tile}>
          <div className={s.lb}>
            <SectionNo no={1} />
            BDĐK tháng {m} của đội
          </div>
          <div className={s.v}>{vn(b.pct)}%</div>
          <Meter big label={`BDĐK ${vn(b.pct)}%, ${b.th}/${b.kh} WO${b.expected !== null ? `, nhịp đều ${vn(b.expected)}%` : ""}`} marker={b.expected} pct={b.pct} />
          <div className={s.hx}>
            <ToneBadge tone={b.pace.tone}>{b.pace.label}</ToneBadge>
            <span className={s.mut}>
              {vn(b.th, 0)} / {vn(b.kh, 0)} WO{b.expected !== null ? ` · nhịp đều ${vn(b.expected)}%` : ""}
            </span>
          </div>
          <div className={s.kvs}>
            <div>
              <span>Chưa thực hiện</span>
              <b>{vn(b.notDone, 0)}</b>
            </div>
            <div>
              <span>Ngày làm việc còn lại</span>
              <b>{b.workDaysLeft ?? "—"}</b>
            </div>
            <div>
              <span>Thực hiện tuần này</span>
              <b>{b.weekDone ?? "—"}</b>
            </div>
          </div>
        </div>
        <div className={s.tile}>
          <div className={s.lb}>
            <SectionNo no={4} />
            SCĐX đạt tuần
          </div>
          <div className={s.v}>{view.scdx.pct === null ? "—" : `${vn(view.scdx.pct)}%`}</div>
          {delta(view.scdx.pct, view.scdx.prevPct, " điểm")}
          <div className={`${s.mut} ${s.sm}`}>
            {view.scdx.total === null ? "Chưa nhập số" : `${view.scdx.dat}/${view.scdx.total} đạt · ${view.scdx.chuaDat} chưa đạt · ${view.scdx.theoDoi} theo dõi`}
          </div>
        </div>
        <div className={`${s.tile} ${view.notOk.length ? s.tileAlert : ""}`}>
          <div className={s.lb}>
            <SectionNo no={4} />
            SCĐX chưa đạt
          </div>
          <div className={s.v}>{view.notOk.length}</div>
          {view.notOk.length ? <ToneBadge tone="crit">Cần xử lý</ToneBadge> : <ToneBadge tone="good">Không có</ToneBadge>}
          <div className={`${s.mut} ${s.sm}`}>{view.notOk.map((r) => r.v.hang_muc_tag || r.id).join(", ") || `${view.follow.length} đang theo dõi / xử lý`}</div>
        </div>
        <div className={s.tile}>
          <div className={s.lb}>
            <SectionNo no={3} />
            Tồn đọng BDĐK
          </div>
          <div className={s.v}>{view.backlog.open.length} mục</div>
          {delta(view.backlog.open.length, view.backlog.prevOpen, " mục", true)}
          <div className={`${s.mut} ${s.sm}`}>{view.backlog.old.length ? `${view.backlog.old.length} mục quá 1 tháng` : "Không có mục tồn lâu"}</div>
        </div>
        <div className={s.tile}>
          <div className={s.lb}>So với tuần trước</div>
          <div className={s.v}>{view.hasPrev ? view.changes.cap_nhat + view.changes.moi : "—"}</div>
          <div className={`${s.mut} ${s.sm}`}>
            {view.hasPrev ? (
              <>
                {view.changes.moi} mới · {view.changes.cap_nhat} cập nhật · {view.changes.khong_doi} không đổi
                {view.changes.dropped ? ` · ${view.changes.dropped} đã bỏ` : ""}
              </>
            ) : (
              "Tuần trước chưa có trên web nên chưa so được theo ID"
            )}
          </div>
        </div>
      </div>

      <div className={s.row2}>
        <Box aside={`${view.attention.length} việc · bấm để mở dòng`} title="Cần chú ý">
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
                <button className={s.linkBtn} onClick={() => goto("ton_dong", r.id)} type="button">
                  {r.v.thang ? `${r.v.thang.slice(5)}/${r.v.thang.slice(0, 4)}` : ""} · {r.v.wo_tagname}
                </button>{" "}
                <span className={s.mut}>{r.v.ly_do}</span>
              </li>
            ))}
          </ul>
        </Box>
        <Box aside={`${sec.khmt.length} mục`} no={6} title="Công việc theo KHMT">
          {sec.khmt.map((r) => (
            <div className={s.mrow} key={r.id}>
              <span title={r.v.noi_dung_yeu_cau}>{r.v.hang_muc}</span>
              {r.pct === null ? <span className={s.mut}>Thường xuyên</span> : <Meter label={`${r.v.hang_muc} ${r.pct}%`} pct={r.pct} />}
              <span className={s.mv}>
                {r.pct === null ? "TX" : `${r.pct}%${r.pct > 100 ? " ▲" : ""}`}
              </span>
            </div>
          ))}
          {!sec.khmt.length ? <p className={`${s.mut} ${s.sm}`}>Không có.</p> : null}
        </Box>
      </div>

      <div className={s.row2}>
        <Box aside={`${view.notOk.length} chưa đạt · ${view.follow.length} theo dõi / xử lý`} no={4} title="Sửa chữa đột xuất">
          <RowList names={names} rows={sec.scdx} section="scdx" title={(r) => [r.v.hang_muc_tag, r.v.noi_dung].filter(Boolean).join(" · ")} view={view} />
        </Box>
        <div className={s.stack}>
          <Box no={5} title="Công việc phát sinh">
            <RowList names={names} rows={sec.phat_sinh} section="phat_sinh" title={(r) => r.v.hang_muc} view={view} />
          </Box>
          <Box no="5b" title="Công việc khác (họp, học tập, hội nghị)">
            {sec.khac.length ? (
              <ul className={s.issues}>
                {sec.khac.map((r) => (
                  <li key={r.id}>
                    <b>{r.v.loai}</b> · {r.v.noi_dung} <span className={s.mut}>{[fmtDate(r.v.bat_dau), fmtDate(r.v.ket_thuc)].filter(Boolean).join(" → ")}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={`${s.mut} ${s.sm}`}>Không có.</p>
            )}
          </Box>
        </div>
      </div>

      <Box aside={`${sec.du_an.length} việc`} no={7} title="Dự án dài hạn, cải tiến, cải tạo, BDTT">
        {sec.du_an.length ? (
          <div className={s.projects}>
            {sec.du_an.map((r) => (
              <article className={s.proj} key={r.id}>
                {/^https:\/\//.test(r.v.link_anh ?? "") ? (
                  // eslint-disable-next-line @next/next/no-img-element -- ảnh ngoài do đội dán link (Drive), không qua next/image
                  <img alt={`Ảnh: ${r.v.ten_cong_viec}`} loading="lazy" referrerPolicy="no-referrer" src={r.v.link_anh} />
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">{r.v.loai || "Khác"}</Badge>
                  {r.v.len_xuong === "x" ? <Badge tone="info">Lên Xưởng</Badge> : null}
                </div>
                <b>{r.v.ten_cong_viec}</b>
                <div className="flex items-center gap-3">
                  <span className={s.big}>{r.pct === null ? "—" : `${vn(r.pct, 0)}%`}</span>
                  <div className="flex-1">
                    <Meter label={`${r.v.ten_cong_viec} ${r.pct ?? 0}%`} pct={r.pct ?? 0} />
                  </div>
                </div>
                <span className={`${s.sm} ${s.pre}`}>{r.v.tinh_hinh}</span>
                <span className={`${s.mut} ${s.sm}`}>{personText(r.v.phu_trach ?? "", names)}</span>
              </article>
            ))}
          </div>
        ) : (
          <p className={`${s.mut} ${s.sm}`}>Không có.</p>
        )}
      </Box>

      <Box aside={`${sec.chuyen_nganh.length} mục`} no={8} title={specialtyTitle}>
        {sec.chuyen_nganh.length ? (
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
                {sec.chuyen_nganh.map((r) => {
                  const age = ageLabel(r.v.ngay ?? "", view.week);
                  return (
                    <tr key={r.id}>
                      <td>{r.v.he_thong}</td>
                      <td>{r.v.thiet_bi}</td>
                      <td className={s.pre}>{r.v.tinh_trang}</td>
                      <td className={s.pre}>{r.v.xu_ly_hien_tai}</td>
                      <td className={s.nw}>{age ? <Badge tone={age.days >= 365 ? "danger" : "neutral"}>{`${r.v.ton_dong_phat_sinh || "Tồn đọng"} ${age.label}`}</Badge> : "—"}</td>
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
        <Box aside={`${sec.tuan_toi.length} việc`} no={9} title="Kế hoạch tuần tới">
          {sec.tuan_toi.length ? (
            <ul className={s.issues}>
              {sec.tuan_toi.map((r) => (
                <li key={r.id}>
                  <b className={s.pre}>{r.v.noi_dung}</b>{" "}
                  <span className={`${s.mut} ${s.sm}`}>
                    {personText(r.v.phu_trach ?? "", names)}
                    {r.v.thoi_gian ? ` · ${r.v.thoi_gian}` : ""}
                    {r.v.lap_lai === "x" ? " · hằng tuần" : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={`${s.mut} ${s.sm}`}>Chưa có.</p>
          )}
        </Box>
        <Box no={10} title="Nhận xét, đề xuất của Đội trưởng">
          <p className={s.pre} style={{ margin: "0 0 8px" }}>
            {data.info.nhanXet || <span className={s.mut}>Chưa có nhận xét.</span>}
          </p>
          {data.info.deXuat ? (
            <div>
              <b className={s.sm}>Đề xuất</b> {data.info.deXuatLenXuong ? <Badge tone="info">Lên Xưởng</Badge> : null}
              <p className={`${s.sm} ${s.pre}`}>{data.info.deXuat}</p>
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
              {r.v.ket_qua ? <ToneBadge tone={r.v.ket_qua === "Chưa đạt" ? "crit" : r.v.ket_qua === "Đạt" ? "good" : "warn"}>{r.v.ket_qua}</ToneBadge> : null}
              {change && change !== "khong_doi" ? <Badge tone={CHANGE_TONE[change]}>{CHANGE_LABEL[change]}</Badge> : null}
              <span className={`${s.mut} ${s.sm}`}>
                <PctCell value={r.pct} />
              </span>
            </div>
            {r.v.tinh_hinh ? <div className={`${s.sm} ${s.pre}`}>{r.v.tinh_hinh}</div> : null}
            {r.v.phu_trach ? <div className={`${s.mut} ${s.sm}`}>{personText(r.v.phu_trach, names)}</div> : null}
          </li>
        );
      })}
    </ul>
  ) : (
    <p className={`${s.mut} ${s.sm}`}>Không có.</p>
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
  const blocking = issues.filter((x) => x.level === "loi");
  const warns = issues.filter((x) => x.level === "canh_bao");
  return (
    <>
      <section className={s.card} id="wr-info">
        <div className={s.ch}>
          <h3>
            <SectionNo no={1} />
            Số liệu tab 0_ThongTin và kiểm tra trước khi gửi
          </h3>
          {blocking.length ? <Badge tone="danger">{blocking.length} lỗi chặn gửi</Badge> : <ToneBadge tone="good">Không có lỗi chặn</ToneBadge>}
        </div>
        <div className={s.scroll}>
          <table className={s.t}>
            <tbody>
              <tr>
                <th>Ngày chốt</th>
                <td>{fmtDate(i.ngayChot) || "—"}</td>
                <th>KH BDĐK tháng</th>
                <td className={s.r}>{i.bddkKeHoach ?? "—"}</td>
                <th>TH lũy kế</th>
                <td className={s.r}>{i.bddkThucHien ?? "—"}</td>
              </tr>
              <tr>
                <th>SCĐX tuần</th>
                <td className={s.r}>{i.scdxTong ?? "—"}</td>
                <th>Đạt / Chưa đạt / Theo dõi</th>
                <td className={s.r}>
                  {i.scdxDat ?? "—"} / {i.scdxChuaDat ?? "—"} / {i.scdxTheoDoi ?? "—"}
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
                <ToneBadge tone={x.level === "loi" ? "crit" : "warn"}>{x.level === "loi" ? "Lỗi" : "Lưu ý"}</ToneBadge>{" "}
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
        const cols = DETAIL_COLUMNS[spec.key];
        const showChange = spec.key !== "tuan_toi" && spec.key !== "khac";
        return (
          <Box aside={`${rows.length} dòng · tab ${spec.tab}`} key={spec.key} no={spec.no} title={spec.key === "chuyen_nganh" ? specialtyTitle : spec.title}>
            {rows.length ? (
              <div className={s.scroll}>
                <table className={s.t}>
                  <thead>
                    <tr>
                      <th>ID / hàng</th>
                      {cols.map(([, label]) => (
                        <th key={label}>{label}</th>
                      ))}
                      {showChange ? <th>So tuần trước</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const change = showChange ? rowChangeOf(view, spec.key, r.id) : undefined;
                      return (
                        <tr id={rowAnchor(spec.key, r.id)} key={r.id}>
                          <td className={s.nw} title={r.id}>{r.v.id_tu_dong ? `Hàng ${r.row}` : r.id}</td>
                          {cols.map(([key]) => (
                            <td
                              className={
                                key === "tien_do" || key === "pct" || key === "ke_hoach" || key === "tich_luy" || key === "thuc_hien"
                                  ? s.r
                                  : DATE_COLS.has(key)
                                    ? s.nw
                                    : LONG_COLS.has(key)
                                      ? `${s.pre} ${s.long}`
                                      : s.pre
                              }
                              key={key}
                            >
                              {key === "pct" || key === "tien_do" ? (
                                <PctCell value={r.pct} />
                              ) : key === "phu_trach" ? (
                                personText(r.v.phu_trach ?? "", names)
                              ) : DATE_COLS.has(key) ? (
                                fmtDate(r.v[key])
                              ) : key === "thang" && r.v.thang ? (
                                `${r.v.thang.slice(5)}/${r.v.thang.slice(0, 4)}`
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
          </Box>
        );
      })}
    </>
  );
};
