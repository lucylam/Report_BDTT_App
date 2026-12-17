"use client";

import { useState } from "react";
import { Badge, Button, Dialog } from "@/components/ui";
import { V10PillTabs } from "@/components/v10/V10Visuals";
import { khmtPercent } from "@/lib/xuong/weekly/parse";
import { isProjectJpeg, isProjectPhotoUrl } from "@/lib/xuong/weekly/photo";
import { parseQuickPasteRows, SECTION_TO_KIND, type WeeklyBookSectionKey } from "@/lib/xuong/weekly/tasks";
import type { WeeklyLeaveSummaryItem, WeeklyTaskRecord } from "@/lib/xuong/weekly/types";
import type { WeeklyMemberRef } from "@/lib/xuong/weekly/view";
import type { IsoWeek } from "@/lib/xuong/weekly/week";
import { ProjectPhotoField } from "./ProjectPhoto";
import s from "./weekly.module.css";

const QUICK_PCTS = [0, 25, 50, 75, 100] as const;

const fieldCls =
  "v10-input mt-1 min-h-9 w-full px-3 py-1.5 text-[0.8438rem] font-medium";
const areaCls =
  "v10-textarea mt-1 min-h-24 w-full px-3 py-2 text-[0.8438rem] font-normal leading-relaxed";

export interface TaskPatchBody {
  readonly detail?: Record<string, string>;
  readonly assigneeText?: string;
  readonly progress?: number;
  readonly statusText?: string;
  readonly closed?: boolean;
  readonly reportToXuong?: boolean;
  readonly repeatWeekly?: boolean;
  readonly noChangeWeek?: IsoWeek;
}

interface SectionFieldSpec {
  readonly primary: readonly [string, string, "text" | "textarea"];
  readonly secondary: readonly [string, string, "text" | "textarea"] | null;
  readonly extras: readonly (readonly [string, string, "text" | "date" | "textarea"])[];
}

const SECTION_FIELDS: Readonly<Record<WeeklyBookSectionKey, SectionFieldSpec>> = {
  pm_backlog: {
    primary: ["wo_tag", "WO / Tagname", "text"],
    secondary: ["reason", "Lý do tồn đọng", "textarea"],
    extras: [
      ["month", "Tháng tồn đọng (yyyy-mm)", "text"],
      ["action_plan", "Hướng xử lý", "textarea"],
      ["note", "Ghi chú", "text"]
    ]
  },
  corrective: {
    primary: ["item_tag", "Hạng mục / Tag thiết bị", "text"],
    secondary: ["content", "Nội dung sự cố / yêu cầu", "textarea"],
    extras: [
      ["wo", "Số WO", "text"],
      ["area", "Khu vực", "text"],
      ["start_date", "Ngày bắt đầu", "date"],
      ["end_date", "Ngày kết thúc / hạn", "date"],
      ["note", "Ghi chú", "text"]
    ]
  },
  adhoc: {
    primary: ["item", "Hạng mục công việc", "text"],
    secondary: ["content", "Nội dung yêu cầu thực hiện", "textarea"],
    extras: [
      ["wo", "Số WO", "text"],
      ["start_date", "Ngày bắt đầu", "date"],
      ["end_date", "Ngày kết thúc", "date"],
      ["note", "Ghi chú", "text"]
    ]
  },
  other: {
    primary: ["category", "Loại (Họp / Học tập / Hội nghị)", "text"],
    secondary: ["content", "Nội dung thực hiện", "textarea"],
    extras: [
      ["start_date", "Ngày bắt đầu", "date"],
      ["end_date", "Ngày kết thúc", "date"],
      ["note", "Ghi chú", "text"]
    ]
  },
  targets: {
    primary: ["item", "Hạng mục KHMT", "text"],
    secondary: ["requirement", "Nội dung yêu cầu", "textarea"],
    extras: [
      ["planned", "Kế hoạch (số)", "text"],
      ["accumulated", "Tích lũy (số)", "text"],
      ["unit", "Đơn vị tính", "text"],
      ["end_date", "Thời hạn (vd: Thường xuyên)", "text"],
      ["note", "Ghi chú", "text"]
    ]
  },
  projects: {
    primary: ["title", "Tên dự án / cải tiến", "text"],
    secondary: ["content", "Nội dung chi tiết", "textarea"],
    extras: [
      ["category", "Loại (Dự án / Cải tiến / Cải tạo / Dịch vụ)", "text"],
      ["milestone", "Mốc hoàn thành", "text"],
      ["note", "Ghi chú", "text"]
    ]
  },
  specialty: {
    primary: ["equipment", "Thiết bị / Hệ thống", "text"],
    secondary: ["condition", "Tình trạng hiện tại", "textarea"],
    extras: [
      ["system", "Hệ thống", "text"],
      ["origin", "Loại (Tồn đọng / Phát sinh)", "text"],
      ["wo", "Số WO", "text"],
      ["date", "Từ ngày", "date"],
      ["solution", "Giải pháp tiếp theo", "textarea"],
      ["expected", "Dự kiến hoàn thành", "text"],
      ["procurement", "Thông tin mua sắm / vật tư", "text"],
      ["note", "Ghi chú", "text"]
    ]
  },
  next_week: {
    primary: ["content", "Nội dung kế hoạch tuần tới", "textarea"],
    secondary: ["timing", "Thời gian dự kiến (vd: T2–T5, Trong tuần)", "text"],
    extras: [["note", "Ghi chú", "text"]]
  }
};

const resultTone = (result: string | undefined): "success" | "danger" | "warning" | "neutral" => {
  if (result === "Đạt") return "success";
  if (result === "Chưa đạt") return "danger";
  if (result === "Theo dõi" || result === "Đang xử lý") return "warning";
  return "neutral";
};

export const WeeklyTaskSection = ({
  section,
  title,
  heading,
  week,
  tasks,
  members,
  nextWeekLeaves,
  busy,
  onAdd,
  onPasteBatch,
  onUpdate,
  onDelete
}: {
  readonly section: WeeklyBookSectionKey;
  readonly title: string;
  /** Chữ đầu thanh lọc; mặc định là tên mục. Thẻ mục bên ngoài đã có tên thì truyền chữ ngắn hơn. */
  readonly heading?: string;
  readonly week: IsoWeek;
  readonly tasks: readonly WeeklyTaskRecord[];
  readonly members: readonly WeeklyMemberRef[];
  readonly nextWeekLeaves: readonly WeeklyLeaveSummaryItem[];
  readonly busy: boolean;
  readonly onAdd: (section: WeeklyBookSectionKey) => void;
  readonly onPasteBatch: (section: WeeklyBookSectionKey, raw: string) => void;
  readonly onUpdate: (taskId: string, patch: TaskPatchBody) => void;
  readonly onDelete: (taskId: string) => void;
}): React.ReactElement => {
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [taskFilter, setTaskFilter] = useState<"all" | "open" | "done">("all");
  const datalistId = `wr-members-${section}`;

  const spec = SECTION_FIELDS[section];
  const showPct = section !== "pm_backlog" && section !== "next_week" && section !== "targets";
  const editingTask = editingId ? (tasks.find((t) => t.id === editingId) ?? null) : null;
  const visibleTasks = tasks.filter((t) =>
    taskFilter === "open" ? t.state === "mo" : taskFilter === "done" ? t.state === "xong" : true
  );

  return (
    <div className={s.stack}>
      <datalist id={datalistId}>
        {members.map((m) => (
          <option key={m.id} value={m.fullName} />
        ))}
      </datalist>

      {section === "next_week" ? (
        <div className="v10-subcard p-3 text-[0.8125rem]">
          <div className="font-semibold">Nhân sự nghỉ phép tuần tới (tự kéo từ Kế hoạch nghỉ phép)</div>
          {nextWeekLeaves.length ? (
            <ul className="mt-1 list-disc pl-5 text-[var(--text-muted)]">
              {nextWeekLeaves.map((lv) => (
                <li key={lv.employeeId}>{lv.summary}</li>
              ))}
            </ul>
          ) : (
            <p className={`${s.mut} ${s.sm} mt-1`}>Không ghi nhận ai nghỉ phép tuần tới trên bảng Kế hoạch nghỉ phép.</p>
          )}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold">{heading ?? title}</span>
          <Badge tone="neutral">{tasks.length} dòng</Badge>
          {tasks.length > 0 ? (
            <V10PillTabs
              activeKey={taskFilter}
              ariaLabel="Lọc trạng thái công việc"
              items={[
                { key: "all", label: "Tất cả" },
                { key: "open", label: "Đang mở" },
                { key: "done", label: "Đã xong" }
              ]}
              onChange={setTaskFilter}
              size="sm"
            />
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button disabled={busy} onClick={() => onAdd(section)} size="sm">
            + Thêm dòng
          </Button>
          <Button disabled={busy} onClick={() => setPasteOpen((v) => !v)} size="sm" variant="secondary">
            {pasteOpen ? "Đóng dán nhanh" : "Dán nhanh từ Excel / Zalo"}
          </Button>
        </div>
      </div>

      {pasteOpen ? (
        <div className="v10-subcard p-3.5">
          <p className={`${s.mut} ${s.sm} mb-2`}>
            Dán mỗi dòng 1 việc (copy nhiều dòng từ Excel giữ nguyên cột Tab, hoặc dán danh sách từ Zalo). Xem trước:{" "}
            <b>{parseQuickPasteRows(section, pasteText).length} dòng</b>.
          </p>
          <textarea
            className="v10-textarea min-h-24 w-full p-2.5 text-[0.8438rem]"
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={`Dán các dòng cho mục ${title}…`}
            value={pasteText}
          />
          <div className="mt-2 flex gap-2">
            <Button
              disabled={busy || !pasteText.trim()}
              onClick={() => {
                onPasteBatch(section, pasteText);
                setPasteText("");
                setPasteOpen(false);
              }}
              size="sm"
            >
              Thêm {parseQuickPasteRows(section, pasteText).length} dòng
            </Button>
            <Button onClick={() => setPasteOpen(false)} size="sm" variant="secondary">
              Hủy
            </Button>
          </div>
        </div>
      ) : null}

      {!tasks.length ? (
        <p className={`${s.mut} ${s.sm}`}>Chưa có dòng nào ở mục này. Bấm &quot;+ Thêm dòng&quot; hoặc &quot;Dán nhanh&quot;.</p>
      ) : (
        <div className={s.scroll}>
          <table className={s.t}>
            <thead>
              <tr>
                <th className={s.r} style={{ width: 42 }}>STT</th>
                <th style={{ minWidth: 230 }}>Nội dung &amp; Tình hình xử lý</th>
                {section === "corrective" ? <th style={{ minWidth: 110 }}>Kết quả</th> : null}
                {section === "targets" ? <th className={s.r} style={{ width: 115 }}>Tích lũy / KH</th> : null}
                {showPct ? <th style={{ minWidth: 165 }}>Tiến độ</th> : null}
                <th style={{ minWidth: 115 }}>Phụ trách</th>
                <th className={s.r} style={{ minWidth: 160 }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {visibleTasks.map((task, idx) => {
                const pText = task.detail[spec.primary[0]] || task.title || "(Chưa nhập nội dung)";
                const sText = spec.secondary ? (task.detail[spec.secondary[0]] ?? "") : "";
                const metaBits = [
                  task.detail.month ? `Tháng ${task.detail.month}` : "",
                  task.detail.wo ? `WO ${task.detail.wo}` : "",
                  task.detail.area || "",
                  task.detail.system || "",
                  task.detail.category || "",
                  task.detail.timing || "",
                  task.detail.milestone ? `Mốc: ${task.detail.milestone}` : ""
                ].filter(Boolean);
                const confirmed = task.lastConfirmedWeek === week;
                const khmtPct = section === "targets" ? khmtPercent(task.detail) : null;

                return (
                  <tr
                    className="transition-colors hover:bg-[var(--surface-muted)]/60"
                    key={task.id}
                    style={task.state === "xong" ? { opacity: 0.78 } : undefined}
                  >
                    <td className={`${s.r} align-top font-semibold text-[var(--text-muted)]`}>{idx + 1}</td>
                    <td
                      className="cursor-pointer align-top"
                      onClick={() => setEditingId(task.id)}
                      title="Bấm để mở khung sửa rộng"
                    >
                      <div className="whitespace-pre-wrap font-semibold leading-snug text-[var(--foreground)]">
                        {pText}
                      </div>
                      {sText && sText !== pText ? (
                        <div className="mt-0.5 whitespace-pre-wrap text-[0.7812rem] leading-relaxed text-[var(--text-muted)]">
                          {sText}
                        </div>
                      ) : null}
                      {section === "corrective" && task.detail.cause ? (
                        <p className="mt-1 whitespace-pre-wrap text-xs"><b>Nguyên nhân</b> · {task.detail.cause}</p>
                      ) : null}
                      {task.statusText && section !== "next_week" ? (
                        <div className="v10-subcard mt-1.5 whitespace-pre-wrap px-2.5 py-1.5 text-[0.7812rem] leading-relaxed text-[var(--foreground)]">
                          {task.statusText}
                        </div>
                      ) : null}
                      {section === "corrective" && task.detail.outcome ? (
                        <p className="mt-1 whitespace-pre-wrap text-xs"><b>Kết quả xử lý</b> · {task.detail.outcome}</p>
                      ) : null}
                      {metaBits.length || task.reportToXuong || task.repeatWeekly || task.closed ? (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {metaBits.map((bit) => (
                            <span
                              className="rounded-md border border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] px-1.5 py-0.5 text-[0.7188rem] font-medium text-[var(--text-muted)]"
                              key={bit}
                            >
                              {bit}
                            </span>
                          ))}
                          {task.reportToXuong ? <Badge tone="info">Lên Xưởng</Badge> : null}
                          {task.repeatWeekly ? <Badge tone="neutral">Lặp tuần</Badge> : null}
                          {task.closed ? <Badge tone="success">Đã xử lý</Badge> : null}
                        </div>
                      ) : null}
                    </td>

                    {section === "corrective" ? (
                      <td className="align-top">
                        <Badge className="v10-nowrap" tone={resultTone(task.detail.result)}>{task.detail.result || "Đang xử lý"}</Badge>
                      </td>
                    ) : null}

                    {section === "targets" ? (
                      <td className={`${s.r} align-top tabular-nums`}>
                        <div className="font-bold">
                          {khmtPct === null ? "Thường xuyên" : `${khmtPct}%`}
                        </div>
                        {task.detail.planned ? (
                          <div className="text-xs text-[var(--text-muted)]">
                            {task.detail.accumulated || 0} / {task.detail.planned} {task.detail.unit || ""}
                          </div>
                        ) : null}
                      </td>
                    ) : null}

                    {showPct ? (
                      <td className="align-top">
                        <div className="mb-1.5 flex items-center justify-between text-[0.75rem] font-semibold tabular-nums">
                          <span>{task.progress}%</span>
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                            <div
                              className="h-full rounded-full bg-[var(--v10-emerald)] transition-all"
                              style={{ width: `${Math.min(100, Math.max(0, task.progress))}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {QUICK_PCTS.map((p) => (
                            <button
                              className={`focus-ring min-h-7 rounded-lg border px-2 text-[0.7188rem] font-semibold transition-colors ${
                                task.progress === p
                                  ? "border-[var(--v10-emerald)] bg-[var(--v10-emerald)] text-white"
                                  : "border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] text-[var(--text-muted)] hover:border-[var(--v10-card-hover-border)] hover:text-[var(--foreground)]"
                              }`}
                              disabled={busy}
                              key={p}
                              onClick={() => onUpdate(task.id, { progress: p })}
                              type="button"
                            >
                              {p}%
                            </button>
                          ))}
                        </div>
                      </td>
                    ) : null}

                    <td className="align-top text-[0.7812rem] font-medium text-[var(--foreground)]">
                      {task.assigneeText || task.assigneeId || <span className={s.mut}>—</span>}
                    </td>

                    <td className={`${s.r} ${s.nw} align-top`}>
                      <div className="flex flex-wrap justify-end gap-1">
                        {section === "pm_backlog" ? (
                          <button
                            className={`focus-ring min-h-8 rounded-lg border px-2.5 text-[0.75rem] font-semibold transition-colors ${
                              task.closed || task.state === "xong"
                                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] text-[var(--text-muted)] hover:border-[var(--v10-card-hover-border)] hover:text-[var(--foreground)]"
                            }`}
                            disabled={busy}
                            onClick={() => onUpdate(task.id, { closed: !(task.closed || task.state === "xong") })}
                            type="button"
                          >
                            {task.closed || task.state === "xong" ? "✓ Đã xử lý" : "Chưa xử lý"}
                          </button>
                        ) : null}
                        {section !== "next_week" ? (
                          <button
                            className={`focus-ring min-h-8 rounded-lg border px-2.5 text-[0.75rem] font-semibold transition-colors ${
                              confirmed
                                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] text-[var(--text-muted)] hover:border-[var(--v10-card-hover-border)] hover:text-[var(--foreground)]"
                            }`}
                            disabled={busy}
                            onClick={() => onUpdate(task.id, { noChangeWeek: week })}
                            title="Xác nhận dòng này không thay đổi trong tuần"
                            type="button"
                          >
                            {confirmed ? "✓ Không đổi" : "Không đổi"}
                          </button>
                        ) : null}
                        <Button onClick={() => setEditingId(task.id)} size="sm" variant="secondary">
                          Sửa
                        </Button>
                        <button
                          aria-label="Xóa dòng"
                          className="focus-ring min-h-8 rounded-lg border border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] px-2.5 text-[0.75rem] font-semibold text-rose-600 transition-colors hover:border-rose-400/50 hover:bg-rose-500/10 dark:text-rose-400"
                          disabled={busy}
                          onClick={() => onDelete(task.id)}
                          type="button"
                        >
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editingTask ? (
        <TaskEditModal
          busy={busy}
          datalistId={datalistId}
          key={editingTask.id}
          onClose={() => setEditingId(null)}
          onSave={(patch) => {
            onUpdate(editingTask.id, patch);
            setEditingId(null);
          }}
          section={section}
          sectionTitle={title}
          showPct={showPct}
          spec={spec}
          task={editingTask}
        />
      ) : null}
      <input type="hidden" value={SECTION_TO_KIND[section]} />
    </div>
  );
};

const TaskEditModal = ({
  task,
  section,
  sectionTitle,
  spec,
  showPct,
  datalistId,
  busy,
  onClose,
  onSave
}: {
  readonly task: WeeklyTaskRecord;
  readonly section: WeeklyBookSectionKey;
  readonly sectionTitle: string;
  readonly spec: SectionFieldSpec;
  readonly showPct: boolean;
  readonly datalistId: string;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onSave: (patch: TaskPatchBody) => void;
}): React.ReactElement => {
  const [detail, setDetail] = useState<Record<string, string>>(() => ({ ...task.detail }));
  const [statusText, setStatusText] = useState(task.statusText);
  const [assigneeText, setAssigneeText] = useState(task.assigneeText || task.assigneeId || "");
  const [progress, setProgress] = useState(task.progress);
  const [closed, setClosed] = useState(task.closed || task.state === "xong");
  const [reportToXuong, setReportToXuong] = useState(task.reportToXuong);
  const [repeatWeekly, setRepeatWeekly] = useState(task.repeatWeekly);
  const [uploading, setUploading] = useState(false);
  const photo = detail.photo_link ?? "";
  const invalidPhoto = section === "projects" && Boolean(photo) && !isProjectPhotoUrl(photo) && !isProjectJpeg(photo);

  const setField = (key: string, val: string): void => setDetail((prev) => ({ ...prev, [key]: val }));

  const submit = (): void => {
    onSave({
      detail,
      statusText,
      assigneeText,
      progress,
      closed: section === "pm_backlog" ? closed : undefined,
      reportToXuong: section === "projects" ? reportToXuong : undefined,
      repeatWeekly: section === "next_week" ? repeatWeekly : undefined
    });
  };

  return (
    <Dialog
      description="Khung nhập rộng — xem trọn nội dung và chỉnh đầy đủ các trường chi tiết."
      eyebrow={sectionTitle}
      onClose={onClose}
      title="Chỉnh sửa công việc"
    >
      <div className="mt-4 max-h-[70vh] space-y-3 overflow-y-auto pr-1">
        {/* Trường chính */}
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          {spec.primary[1]}
          {spec.primary[2] === "textarea" ? (
            <textarea
              className={areaCls}
              maxLength={2000}
              onChange={(e) => setField(spec.primary[0], e.target.value)}
              rows={3}
              value={detail[spec.primary[0]] ?? ""}
            />
          ) : (
            <input
              className={fieldCls}
              maxLength={2000}
              onChange={(e) => setField(spec.primary[0], e.target.value)}
              type="text"
              value={detail[spec.primary[0]] ?? ""}
            />
          )}
        </label>

        {/* Trường phụ chính */}
        {spec.secondary ? (
          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            {spec.secondary[1]}
            {spec.secondary[2] === "textarea" ? (
              <textarea
                className={areaCls}
                maxLength={2000}
                onChange={(e) => setField(spec.secondary![0], e.target.value)}
                rows={3}
                value={detail[spec.secondary[0]] ?? ""}
              />
            ) : (
              <input
                className={fieldCls}
                maxLength={2000}
                onChange={(e) => setField(spec.secondary![0], e.target.value)}
                type="text"
                value={detail[spec.secondary[0]] ?? ""}
              />
            )}
          </label>
        ) : null}

        {section === "corrective" ? (
          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            Nguyên nhân
            <textarea className={areaCls} maxLength={2000} onChange={(e) => setField("cause", e.target.value)} rows={2} value={detail.cause ?? ""} />
          </label>
        ) : null}

        {/* Tình hình / Xử lý */}
        {section !== "next_week" ? (
          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            Tình hình thực hiện / Hướng xử lý
            <textarea
              className={areaCls}
              maxLength={3000}
              onChange={(e) => setStatusText(e.target.value)}
              placeholder="Ghi ngắn gọn tình hình hiện tại, vướng mắc hoặc bước tiếp theo…"
              rows={3}
              value={statusText}
            />
          </label>
        ) : null}

        {section === "corrective" ? (
          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            Kết quả xử lý
            <textarea className={areaCls} maxLength={2000} onChange={(e) => setField("outcome", e.target.value)} rows={2} value={detail.outcome ?? ""} />
          </label>
        ) : null}

        {/* Hàng thông tin ngắn: Phụ trách, Tiến độ, Kết quả */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            Phụ trách (NV / Tổ / Nhóm)
            <input
              className={fieldCls}
              list={datalistId}
              onChange={(e) => setAssigneeText(e.target.value)}
              placeholder="Chọn hoặc gõ tên…"
              value={assigneeText}
            />
          </label>

          {section === "corrective" ? (
            <label className="block text-xs font-semibold text-[var(--text-muted)]">
              Kết quả SCĐX
              <select
                className={fieldCls}
                onChange={(e) => setField("result", e.target.value)}
                value={detail.result || "Đang xử lý"}
              >
                <option value="Đạt">Đạt</option>
                <option value="Chưa đạt">Chưa đạt</option>
                <option value="Theo dõi">Theo dõi</option>
                <option value="Đang xử lý">Đang xử lý</option>
              </select>
            </label>
          ) : null}

          {section === "projects" ? (
            <label className="block text-xs font-semibold text-[var(--text-muted)]">
              Tiến độ hoàn thành (%)
              <input
                className={fieldCls}
                max={100}
                min={0}
                onChange={(e) => setProgress(Math.max(0, Math.min(100, Math.round(Number(e.target.value)))))}
                type="number"
                value={progress}
              />
            </label>
          ) : showPct ? (
            <label className="block text-xs font-semibold text-[var(--text-muted)]">
              Tiến độ hoàn thành ({progress}%)
              <div className="mt-1 flex flex-wrap gap-1">
                {QUICK_PCTS.map((p) => (
                  <button
                    className={`focus-ring min-h-9 flex-1 rounded-xl border text-[0.75rem] font-semibold transition-colors ${
                      progress === p
                        ? "border-[var(--v10-emerald)] bg-[var(--v10-emerald)] text-white"
                        : "border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] hover:border-[var(--v10-card-hover-border)]"
                    }`}
                    key={p}
                    onClick={() => setProgress(p)}
                    type="button"
                  >
                    {p}%
                  </button>
                ))}
              </div>
            </label>
          ) : null}
        </div>

        {/* Các cờ trạng thái */}
        <div className="flex flex-wrap gap-4 pt-1">
          {section === "pm_backlog" ? (
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input checked={closed} onChange={(e) => setClosed(e.target.checked)} type="checkbox" />
              Đã xử lý xong tồn đọng này
            </label>
          ) : null}
          {section === "projects" ? (
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input checked={reportToXuong} onChange={(e) => setReportToXuong(e.target.checked)} type="checkbox" />
              Đưa hạng mục này lên Báo cáo Xưởng
            </label>
          ) : null}
          {section === "next_week" ? (
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input checked={repeatWeekly} onChange={(e) => setRepeatWeekly(e.target.checked)} type="checkbox" />
              Công việc lặp lại hằng tuần
            </label>
          ) : null}
        </div>

        {section === "projects" ? (
          <ProjectPhotoField onChange={(src) => setField("photo_link", src)} onUploading={setUploading} uploading={uploading} value={photo} />
        ) : null}

        {/* Các trường chi tiết phụ */}
        {spec.extras.length ? (
          <div className="grid gap-3 border-t border-[var(--line)] pt-3 sm:grid-cols-2">
            {spec.extras.map(([key, label, kind]) => (
              <label
                className={`block text-xs font-semibold text-[var(--text-muted)] ${kind === "textarea" ? "sm:col-span-2" : ""}`}
                key={key}
              >
                {label}
                {kind === "textarea" ? (
                  <textarea
                    className={areaCls}
                    maxLength={2000}
                    onChange={(e) => setField(key, e.target.value)}
                    rows={2}
                    value={detail[key] ?? ""}
                  />
                ) : (
                  <input
                    className={fieldCls}
                    maxLength={2000}
                    onChange={(e) => setField(key, e.target.value)}
                    type={kind}
                    value={detail[key] ?? ""}
                  />
                )}
              </label>
            ))}
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex justify-end gap-2 border-t border-[var(--line)] pt-3">
        <Button disabled={busy} onClick={onClose} variant="secondary">
          Đóng
        </Button>
        <Button disabled={busy || uploading || invalidPhoto} onClick={submit}>
          Lưu thay đổi
        </Button>
      </div>
    </Dialog>
  );
};
