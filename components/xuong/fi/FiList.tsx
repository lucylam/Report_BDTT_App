import { useState } from "react";
import { Badge, Button } from "@/components/ui";
import { executionLabels, fold, statuses, statusTone, units, type FiSummary } from "./model";

export function FiRows({
  items,
  onOpen,
  empty = "Chưa có sáng kiến."
}: {
  items: FiSummary[];
  onOpen: (id: string) => void;
  empty?: string;
}) {
  const [limit, setLimit] = useState(25);
  if (!items.length) return <p className="fi-empty">{empty}</p>;
  return (
    <>
      <ul className="fi-list">
        {items.slice(0, limit).map((item) => (
          <li key={item.id}>
            <button type="button" className="fi-item focus-ring" onClick={() => onOpen(item.id)}>
              <span className="min-w-0">
                <span className="fi-code">{item.sk_code}</span>
                <strong className="fi-item-title">{item.title}</strong>
                <span className="fi-meta">
                  {item.author_name} · {units[item.org_unit_id] ?? item.org_unit_id} ·{" "}
                  {item.registration_month}/{item.registration_year}
                </span>
              </span>
              <span className="fi-item-state">
                <Badge tone={statusTone[item.status]}>{statuses[item.status] ?? item.status}</Badge>
                {item.execution_status && (
                  <small>{executionLabels[item.execution_status] ?? item.execution_status}</small>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {items.length > limit && (
        <Button variant="secondary" size="sm" onClick={() => setLimit(limit + 25)}>
          Xem thêm ({items.length - limit})
        </Button>
      )}
    </>
  );
}

const months = Array.from({ length: 12 }, (_, i) => i + 1);
export function FiList({
  items,
  onOpen,
  title,
  review = false
}: {
  items: FiSummary[];
  onOpen: (id: string) => void;
  title: string;
  review?: boolean;
}) {
  const [term, setTerm] = useState("");
  const [org, setOrg] = useState("");
  const [status, setStatus] = useState(review ? "pending" : "");
  const [reg, setReg] = useState("");
  const [khmt, setKhmt] = useState("");
  const [author, setAuthor] = useState("");
  const authors = [...new Set(items.map((item) => item.author_name))].sort((a, b) =>
    a.localeCompare(b, "vi")
  );
  const needle = fold(term);
  const filtered = items.filter(
    (item) =>
      (!org || item.org_unit_id === org) &&
      (status === "pending"
        ? ["submitted", "reviewed"].includes(item.status)
        : status === "public"
          ? ["approved", "completed"].includes(item.status)
          : !status || status === item.status) &&
      (!reg || item.registration_month === Number(reg)) &&
      (!khmt || (item.consider_for_khmt && item.khmt_month === Number(khmt))) &&
      (!author || item.author_name === author) &&
      (!needle || fold([item.title, item.sk_code, item.author_name].join(" ")).includes(needle))
  );
  return (
    <section className="fi-panel v10-card">
      <div className="fi-heading">
        <h2>{title}</h2>
        <span className="fi-count">{filtered.length}</span>
      </div>
      <div className="fi-filters">
        <label className="fi-search">
          Tìm sáng kiến
          <input
            type="search"
            placeholder="Mã FI, tên hoặc tác giả"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </label>
        <label>
          Đơn vị
          <select value={org} onChange={(e) => setOrg(e.target.value)}>
            <option value="">Tất cả</option>
            {Object.entries(units).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Trạng thái
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tất cả</option>
            {review && <option value="pending">Đang chờ xử lý</option>}
            <option value="public">Đã công bố</option>
            {Object.entries(statuses).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <details className="fi-more">
        <summary>Bộ lọc bổ sung</summary>
        <div className="fi-filters">
          <label>
            Tác giả
            <select value={author} onChange={(e) => setAuthor(e.target.value)}>
              <option value="">Tất cả</option>
              {authors.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Tháng đăng ký
            <select value={reg} onChange={(e) => setReg(e.target.value)}>
              <option value="">Cả năm</option>
              {months.map((n) => (
                <option key={n} value={n}>
                  Tháng {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            Tháng KHMT
            <select value={khmt} onChange={(e) => setKhmt(e.target.value)}>
              <option value="">Cả năm</option>
              {months.map((n) => (
                <option key={n} value={n}>
                  Tháng {n}
                </option>
              ))}
            </select>
          </label>
        </div>
      </details>
      <FiRows
        key={[term, org, status, author, reg, khmt].join("|")}
        items={filtered}
        onOpen={onOpen}
        empty="Không có sáng kiến phù hợp."
      />
    </section>
  );
}
