import { useMemo, useState } from "react";
import { Alert, Badge, Button, Select, Widget, WidgetHeader } from "@/components/ui";
import { V10KpiCard, V10PillTabs } from "@/components/v10/V10Visuals";
import { buildFiMatrix, FI_MATRIX_UNITS } from "@/lib/xuong/fi/dashboard";
import { cn } from "@/lib/ui";
import { FiRows } from "./FiList";
import { fiRequest, isPending, jsonBody, units, type FiOverview } from "./model";

const ratings: Record<string, string> = {
  not_completed: "Không hoàn thành",
  completed: "Hoàn thành",
  good: "Hoàn thành tốt",
  excellent: "Hoàn thành xuất sắc"
};
const allocationLabels: Record<string, string> = {
  matched: "Đủ định mức",
  excess: "Vượt định mức",
  shortage: "Thiếu định mức",
  missing_fi: "Chưa có FI",
  no_report: "Chưa đánh giá",
  future: "Chưa tới"
};
type Mode = "khmt" | "registration" | "pool";
type Preview = {
  selected_sk_ids: string[];
  released_sk_ids: string[];
  required_count: number;
  available_count: number;
  can_finalize: boolean;
  preview_token: string;
};
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

export function FiDashboard({
  data,
  year,
  today,
  onOpen,
  onChange
}: {
  data: FiOverview;
  year: number;
  today: string;
  onOpen: (id: string) => void;
  onChange: () => void;
}) {
  const currentYear = Number(today.slice(0, 4));
  const [mode, setMode] = useState<Mode>("khmt");
  const [unit, setUnit] = useState<string>(
    FI_MATRIX_UNITS.some((u) => u === data.org_unit_id) ? data.org_unit_id! : "tbch"
  );
  const [month, setMonth] = useState(year === currentYear ? Number(today.slice(5, 7)) : year < currentYear ? 12 : 1);
  const [rating, setRating] = useState("");
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string }>();

  const matrix = useMemo(
    () => buildFiMatrix(data.items, data.assessments, data.allocations, year, today),
    [data, year, today]
  );
  const at = (u: string, m: number) => matrix.find((c) => c.org_unit_id === u && c.month === m)!;
  const cell = at(unit, month);
  const status = (c: typeof cell) => (c.cell_status === "future" ? "future" : c.allocation_status);
  const count = (c: typeof cell) => (mode === "registration" ? c.registered_count : c.khmt_count);

  const kpi = useMemo(() => {
    const byMonth = (pick: (c: (typeof matrix)[number]) => number) =>
      MONTHS.map((m) => matrix.filter((c) => c.month === m).reduce((s, c) => s + pick(c), 0));
    const registered = byMonth((c) => c.registered_count);
    const khmt = byMonth((c) => c.khmt_count);
    // Tháng đang chạy chưa kết thúc: không tính là thiếu.
    const closed = (c: (typeof matrix)[number]) => `${year}-${String(c.month).padStart(2, "0")}` < today.slice(0, 7);
    const gaps = byMonth((c) => (closed(c) && ["shortage", "missing_fi"].includes(c.allocation_status) ? 1 : 0));
    const required = matrix.reduce((s, c) => s + (c.required_count ?? 0), 0);
    const past = matrix.filter(closed).length;
    const pending = data.items.filter(isPending);
    return {
      registered,
      khmt,
      gaps,
      required,
      past,
      pending: pending.length,
      waitingApproval: pending.filter((i) => i.status === "reviewed").length,
      sum: (v: number[]) => v.reduce((a, b) => a + b, 0)
    };
  }, [matrix, data.items, year, today]);

  const guard = data.guards.find((g) => g.year === year && g.month === month && g.org_unit_id === unit);
  const assessment = data.assessments.find((a) => a.year === year && a.month === month && a.org_unit_id === unit);
  const canRate =
    (data.role === "fi_admin" || data.role === "fi_coordinator") &&
    !guard?.is_locked &&
    (year > 2026 || (year === 2026 && month >= 7));
  const selectedRating = rating || assessment?.assessment || "";
  const canAllocate = data.role === "fi_admin" || (data.role === "team_account" && data.org_unit_id === unit);
  const args = { org_unit_id: unit, year, month };

  function select(u: string, m: number) {
    setUnit(u);
    setMonth(m);
    setPreview(undefined);
    setMessage(undefined);
    setRating("");
  }
  async function act(action: string) {
    setBusy(true);
    setMessage(undefined);
    try {
      if (action === "preview")
        setPreview(await fiRequest<Preview>(`/allocation?org_unit_id=${unit}&year=${year}&month=${month}`));
      else {
        if (action === "allocate" && preview)
          await fiRequest(
            "/allocation",
            jsonBody("POST", { ...args, selected_sk_ids: preview.selected_sk_ids, preview_token: preview.preview_token })
          );
        else
          await fiRequest(
            "/period",
            jsonBody("POST", { ...args, action, assessment: selectedRating, revision: guard?.revision ?? 0 })
          );
        setMessage({ tone: "success", text: "Đã cập nhật kỳ FI." });
        setPreview(undefined);
        onChange();
      }
    } catch (error) {
      setMessage({ tone: "danger", text: error instanceof Error ? error.message : "Chưa cập nhật được kỳ FI." });
      setPreview(undefined);
    } finally {
      setBusy(false);
    }
  }

  const list = data.items.filter(
    (i) =>
      i.org_unit_id === unit &&
      i.status !== "draft" &&
      (mode === "registration"
        ? i.registration_year === year && i.registration_month === month
        : ["approved", "completed"].includes(i.status) &&
          (mode === "pool" ? !i.consider_for_khmt : i.consider_for_khmt && i.khmt_year === year && i.khmt_month === month))
  );
  const code = (id: string) => data.items.find((i) => i.id === id)?.sk_code ?? id;
  const thisMonth = year === currentYear ? Number(today.slice(5, 7)) : null;

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <V10KpiCard
          icon="list"
          index={0}
          label={`Đăng ký năm ${year}`}
          value={String(kpi.sum(kpi.registered))}
          sparkline={kpi.registered}
          deltaTone="neutral"
          subValue={thisMonth ? `Tháng ${thisMonth}: ${kpi.registered[thisMonth - 1]}` : undefined}
        />
        <V10KpiCard
          icon="check"
          index={1}
          label="Ghi nhận KHMT"
          value={String(kpi.sum(kpi.khmt))}
          sparkline={kpi.khmt}
          deltaTone="positive"
          subValue={kpi.required ? `Định mức ${kpi.required}` : "Chưa có định mức"}
        />
        <V10KpiCard
          icon="history"
          index={2}
          label="Đang chờ xử lý"
          value={String(kpi.pending)}
          sparkline={kpi.registered}
          deltaTone={kpi.pending ? "warning" : "neutral"}
          deltaLabel={kpi.waitingApproval ? `${kpi.waitingApproval} chờ phê duyệt` : undefined}
          subValue="Mọi năm"
        />
        <V10KpiCard
          icon="alert"
          index={3}
          label="Ô thiếu FI"
          value={String(kpi.sum(kpi.gaps))}
          sparkline={kpi.gaps}
          deltaTone={kpi.sum(kpi.gaps) ? "danger" : "positive"}
          subValue={`trên ${kpi.past} ô tháng đã khép`}
        />
      </div>

      <Widget>
        <WidgetHeader
          title={`Ma trận FI theo tổ · ${year}`}
          subtitle="Bấm một ô để xem sáng kiến, đánh giá và phân bổ của tổ trong tháng."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <V10PillTabs
                activeKey={mode}
                ariaLabel="Góc nhìn ma trận"
                size="sm"
                items={[
                  { key: "khmt", label: "Ghi nhận KHMT" },
                  { key: "registration", label: "Đăng ký" },
                  { key: "pool", label: "Kho chờ gán" }
                ]}
                onChange={setMode}
              />
              <a
                className="v10-pill-tab focus-ring !min-h-7 !px-2.5 !py-1 !text-[0.75rem]"
                href={`/api/xuong/fi/export?year=${year}`}
              >
                Tải Excel
              </a>
            </div>
          }
        />
        <div className="v10-table-wrap mt-3">
          <table className="v10-table fi-matrix">
            <caption className="sr-only">Số sáng kiến theo tổ và tháng năm {year}</caption>
            <thead>
              <tr>
                <th>Tổ</th>
                {MONTHS.map((m) => (
                  <th key={m} className={cn(m === thisMonth && "fi-now")}>
                    T{m}
                  </th>
                ))}
                <th>Cả năm</th>
              </tr>
            </thead>
            <tbody>
              {FI_MATRIX_UNITS.map((u) => {
                const row = MONTHS.map((m) => at(u, m));
                return (
                  <tr key={u}>
                    <th scope="row">{units[u]}</th>
                    {row.map((c) => (
                      <td key={c.month}>
                        <button
                          type="button"
                          disabled={busy}
                          title={allocationLabels[status(c)]}
                          aria-label={`${units[u]} tháng ${c.month}`}
                          aria-pressed={u === unit && c.month === month}
                          className={cn(
                            "fi-cell focus-ring",
                            mode === "registration"
                              ? `fi-heat-${Math.min(count(c), 3)}`
                              : `fi-cell--${status(c)}`
                          )}
                          onClick={() => select(u, c.month)}
                        >
                          {count(c)}
                        </button>
                      </td>
                    ))}
                    <td className="fi-total">{row.reduce((s, c) => s + count(c), 0)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Toàn xưởng</th>
                {MONTHS.map((m) => (
                  <td key={m} className="fi-total">
                    {FI_MATRIX_UNITS.reduce((s, u) => s + count(at(u, m)), 0)}
                  </td>
                ))}
                <td className="fi-total">{matrix.reduce((s, c) => s + count(c), 0)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {mode !== "registration" && (
          <ul className="fi-legend" aria-label="Chú giải màu">
            {["matched", "excess", "shortage", "missing_fi", "no_report", "future"].map((k) => (
              <li key={k}>
                <span className={cn("fi-swatch", `fi-cell--${k}`)} aria-hidden="true" />
                {allocationLabels[k]}
              </li>
            ))}
          </ul>
        )}
      </Widget>

      <Widget>
        <WidgetHeader
          title={`${units[unit]} · Tháng ${month}/${year}`}
          subtitle={
            mode === "pool"
              ? "Sáng kiến đã duyệt, chưa gán tháng KHMT"
              : mode === "registration"
                ? "Sáng kiến đăng ký trong tháng"
                : "Sáng kiến ghi nhận KHMT trong tháng"
          }
          action={
            <div className="flex flex-wrap gap-1.5">
              {guard?.is_locked && <Badge tone="neutral">Đã khóa</Badge>}
              <Badge
                tone={
                  status(cell) === "shortage"
                    ? "warning"
                    : status(cell) === "missing_fi"
                      ? "danger"
                      : ["matched", "excess"].includes(status(cell))
                        ? "success"
                        : "neutral"
                }
              >
                {allocationLabels[status(cell)]}
              </Badge>
            </div>
          }
        />
        <dl className="fi-stats">
          <div>
            <dt>Đánh giá tháng</dt>
            <dd>{assessment ? ratings[assessment.assessment] : "Chưa có"}</dd>
          </div>
          <div>
            <dt>Ghi nhận KHMT</dt>
            <dd>{cell.khmt_count}</dd>
          </div>
          <div>
            <dt>Định mức</dt>
            <dd>{cell.required_count ?? "—"}</dd>
          </div>
          <div>
            <dt>Đăng ký</dt>
            <dd>{cell.registered_count}</dd>
          </div>
        </dl>
        {(canRate || data.role === "fi_admin" || (canAllocate && !guard?.is_locked)) && (
          <div className="fi-toolbar">
            {canRate && (
              <>
                <Select
                  aria-label="Mức đánh giá"
                  className="w-auto min-w-48"
                  value={selectedRating}
                  onChange={(e) => setRating(e.target.value)}
                >
                  <option value="">Chọn mức đánh giá</option>
                  {Object.entries(ratings).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
                <Button size="sm" disabled={busy || !selectedRating} onClick={() => act("assessment")}>
                  Lưu đánh giá
                </Button>
              </>
            )}
            {canAllocate && !guard?.is_locked && (
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => act("preview")}>
                Xem trước phân bổ
              </Button>
            )}
            {data.role === "fi_admin" && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(guard?.is_locked ? "unlock" : "lock")}>
                {guard?.is_locked ? "Mở khóa kỳ" : "Khóa kỳ"}
              </Button>
            )}
          </div>
        )}
        {preview && (
          <div className="fi-preview">
            <p>
              Có <strong>{preview.available_count}</strong> sáng kiến, định mức <strong>{preview.required_count}</strong>.
              Đề xuất: {preview.selected_sk_ids.map(code).join(", ") || "không gán sáng kiến nào"}.
              {preview.released_sk_ids.length > 0 && <> Bỏ gán: {preview.released_sk_ids.map(code).join(", ")}.</>}
            </p>
            <Button size="sm" disabled={busy || !preview.can_finalize} onClick={() => act("allocate")}>
              Chốt phân bổ
            </Button>
          </div>
        )}
        {message && (
          <Alert className="mt-3" tone={message.tone}>
            <span role="status">{message.text}</span>
          </Alert>
        )}
        <div className="mt-3">
          <FiRows items={list} onOpen={onOpen} empty="Không có sáng kiến trong ô này." />
        </div>
      </Widget>
    </div>
  );
}
