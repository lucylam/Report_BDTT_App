import { useState } from "react";
import { Button } from "@/components/ui";
import { buildFiMatrix, FI_MATRIX_UNITS } from "@/lib/xuong/fi/dashboard";
import { FiRows } from "./FiList";
import { fiRequest, jsonBody, units, type FiOverview } from "./model";

const ratings: Record<string, string> = {
  not_completed: "Không hoàn thành",
  completed: "Hoàn thành",
  good: "Hoàn thành tốt",
  excellent: "Hoàn thành xuất sắc"
};
const allocationLabels: Record<string, string> = {
  matched: "Đủ định mức",
  shortage: "Thiếu so với định mức",
  excess: "Vượt định mức",
  missing_fi: "Chưa ghi nhận sáng kiến",
  no_report: "Chưa có đánh giá"
};
type Preview = {
  selected_sk_ids: string[];
  released_sk_ids: string[];
  required_count: number;
  available_count: number;
  can_finalize: boolean;
  preview_token: string;
};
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
  const [mode, setMode] = useState("khmt"),
    [unit, setUnit] = useState("tbch"),
    [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [rating, setRating] = useState(""),
    [preview, setPreview] = useState<Preview>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const matrix = buildFiMatrix(data.items, data.assessments, data.allocations, year, today);
  const cell = matrix.find((c) => c.month === month && c.org_unit_id === unit)!;
  const guard = data.guards.find((g) => g.year === year && g.month === month && g.org_unit_id === unit);
  const assessment = data.assessments.find(
    (a) => a.year === year && a.month === month && a.org_unit_id === unit
  );
  const canRate = data.role === "fi_admin" || data.role === "fi_coordinator";
  const selectedRating = rating || assessment?.assessment || "";
  const canAllocate = data.role === "fi_admin" || (data.role === "team_account" && data.org_unit_id === unit);
  const args = { org_unit_id: unit, year, month };
  function select(u: string, m: number) {
    setUnit(u);
    setMonth(m);
    setPreview(undefined);
    setMessage("");
    setRating("");
  }
  async function act(action: string) {
    setBusy(true);
    setMessage("");
    try {
      if (action === "preview")
        setPreview(await fiRequest<Preview>(`/allocation?org_unit_id=${unit}&year=${year}&month=${month}`));
      else {
        if (action === "allocate" && preview)
          await fiRequest(
            "/allocation",
            jsonBody("POST", {
              ...args,
              selected_sk_ids: preview.selected_sk_ids,
              preview_token: preview.preview_token
            })
          );
        else
          await fiRequest(
            "/period",
            jsonBody("POST", { ...args, action, assessment: selectedRating, revision: guard?.revision ?? 0 })
          );
        setMessage("Đã cập nhật kỳ FI.");
        setPreview(undefined);
        onChange();
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Chưa cập nhật được kỳ FI.");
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
          (mode === "pool"
            ? !i.consider_for_khmt
            : i.consider_for_khmt && i.khmt_year === year && i.khmt_month === month))
  );
  return (
    <section className="fi-panel v10-card">
      <div className="fi-heading">
        <h2>Ma trận FI {year}</h2>
        <a href={`/api/xuong/fi/export?year=${year}`}>Tải Excel</a>
      </div>
      <label>
        Góc nhìn{" "}
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="khmt">Ghi nhận KHMT</option>
          <option value="registration">Đăng ký</option>
          <option value="pool">Kho chờ gán</option>
        </select>
      </label>
      <div className="fi-table-scroll">
        <table>
          <caption className="sr-only">Số sáng kiến theo tổ và tháng</caption>
          <thead>
            <tr>
              <th>Tổ</th>
              {matrix.slice(0, 12).map((c) => (
                <th key={c.month}>T{c.month}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FI_MATRIX_UNITS.map((u) => (
              <tr key={u}>
                <th>{units[u]}</th>
                {matrix
                  .filter((c) => c.org_unit_id === u)
                  .map((c) => (
                    <td key={c.month} title={allocationLabels[c.allocation_status]}>
                      <button
                        disabled={busy}
                        type="button"
                        aria-label={units[u] + " tháng " + c.month}
                        aria-pressed={u === unit && c.month === month}
                        onClick={() => select(u, c.month)}
                      >
                        {mode === "registration" ? c.registered_count : c.khmt_count}
                      </button>
                    </td>
                  ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>
        {units[unit]} · Tháng {month}/{year}
        {guard?.is_locked ? " · Đã khóa" : ""}
      </h3>
      <p>
        Đánh giá {assessment ? ratings[assessment.assessment] : "chưa có"} · KHMT {cell.khmt_count} · Định mức{" "}
        {cell.required_count ?? "chưa có"}
      </p>
      {canRate && !guard?.is_locked && (year > 2026 || (year === 2026 && month >= 7)) && (
        <div className="fi-controls">
          <label>
            Mức đánh giá{" "}
            <select value={selectedRating} onChange={(e) => setRating(e.target.value)}>
              <option value="">Chọn mức đánh giá</option>
              {Object.entries(ratings).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <Button size="sm" disabled={busy || !selectedRating} onClick={() => act("assessment")}>
            Lưu đánh giá
          </Button>
        </div>
      )}
      <div className="fi-controls">
        {data.role === "fi_admin" && (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => act(guard?.is_locked ? "unlock" : "lock")}
          >
            {guard?.is_locked ? "Mở khóa kỳ" : "Khóa kỳ"}
          </Button>
        )}
        {canAllocate && !guard?.is_locked && (
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => act("preview")}>
            Xem trước phân bổ
          </Button>
        )}
      </div>
      {preview && (
        <div>
          <p>
            Có {preview.available_count} sáng kiến, định mức {preview.required_count}. Đề xuất{" "}
            {preview.selected_sk_ids
              .map((id) => data.items.find((i) => i.id === id)?.sk_code ?? id)
              .join(", ") || "0 sáng kiến"}
            .
          </p>
          {preview.released_sk_ids.length > 0 && (
            <p>
              Bỏ gán{" "}
              {preview.released_sk_ids
                .map((id) => data.items.find((i) => i.id === id)?.sk_code ?? id)
                .join(", ")}
            </p>
          )}
          <Button disabled={busy || !preview.can_finalize} onClick={() => act("allocate")}>
            Chốt phân bổ
          </Button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
      <FiRows items={list} onOpen={onOpen} />
    </section>
  );
}
