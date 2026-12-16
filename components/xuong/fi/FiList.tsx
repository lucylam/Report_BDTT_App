import { useMemo, useState } from "react";
import { Badge, Button, EmptyState, Icon, Input, Select, Widget } from "@/components/ui";
import { executionLabels, fold, isMine, isPending, planInfo, planLabel, statuses, statusTone, units, type FiSummary } from "./model";

const PAGE = 30;

const khmtLabel = (item: FiSummary) =>
  item.consider_for_khmt && item.khmt_month ? `T${item.khmt_month}/${item.khmt_year}` : "—";

/** Bảng sáng kiến: bảng v10 trên máy tính, thẻ gọn trên điện thoại. */
export function FiRows({
  items,
  onOpen,
  empty = "Chưa có SK-CTKT."
}: {
  items: FiSummary[];
  onOpen: (id: string) => void;
  empty?: string;
}) {
  const [limit, setLimit] = useState(PAGE);
  if (!items.length) return <p className="fi-empty">{empty}</p>;
  const shown = items.slice(0, limit);
  return (
    <div className="grid gap-3">
      <div className="v10-table-wrap fi-rows">
        <table className="v10-table fi-table">
          <thead>
            <tr>
              <th className="w-[11rem]">Mã</th>
              <th>SK-CTKT</th>
              <th className="w-[5.5rem]">Tháng ĐK</th>
              <th className="w-[5.5rem]">KHMT</th>
              <th className="w-[9.5rem]">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((item) => (
              <tr key={item.id} className="cursor-pointer" onClick={() => onOpen(item.id)}>
                <td className="fi-code" data-col="code">{item.sk_code}</td>
                <td data-col="title">
                  <button
                    type="button"
                    className="fi-title focus-ring"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(item.id);
                    }}
                  >
                    {item.title}
                  </button>
                  <span className="fi-sub">
                    {item.author_name} · {units[item.org_unit_id] ?? item.org_unit_id}
                    {planLabel(item) && (
                      <span className={planInfo(item).done ? "fi-plan fi-plan-done" : "fi-plan"}>
                        {" · "}
                        {planLabel(item)}
                      </span>
                    )}
                  </span>
                </td>
                <td className="tabular-nums" data-col="reg">
                  <span className="fi-mlabel">Đăng ký </span>
                  {item.registration_month}/{item.registration_year}
                </td>
                <td className="tabular-nums" data-col="khmt" data-empty={khmtLabel(item) === "—" || undefined}>
                  <span className="fi-mlabel">KHMT </span>
                  {khmtLabel(item)}
                </td>
                <td data-col="status">
                  <Badge tone={statusTone[item.status] ?? "neutral"}>{statuses[item.status] ?? item.status}</Badge>
                  {item.execution_status && (
                    <span className="fi-sub">{executionLabels[item.execution_status] ?? item.execution_status}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {items.length > limit && (
        <div>
          <Button variant="secondary" size="sm" onClick={() => setLimit(limit + PAGE)}>
            Xem thêm {Math.min(PAGE, items.length - limit)} / còn {items.length - limit}
          </Button>
        </div>
      )}
    </div>
  );
}

export type FiListMode = "cua-toi" | "duyet" | "tat-ca";

type Group = { key: string; label: string; match: (item: FiSummary) => boolean };
const other = ["rejected", "deferred", "cancelled"];
const GROUPS: Record<FiListMode, Group[]> = {
  "cua-toi": [
    { key: "draft", label: "Bản nháp", match: (i) => i.status === "draft" },
    { key: "pending", label: "Đang chờ xử lý", match: isPending },
    { key: "approved", label: "Đã duyệt", match: (i) => i.status === "approved" },
    { key: "completed", label: "Hoàn thành", match: (i) => i.status === "completed" },
    { key: "other", label: "Từ chối / hoãn / hủy", match: (i) => other.includes(i.status) }
  ],
  duyet: [
    { key: "submitted", label: "Chờ thẩm định", match: (i) => i.status === "submitted" },
    { key: "reviewed", label: "Chờ phê duyệt", match: (i) => i.status === "reviewed" },
    { key: "need_more_info", label: "Cần bổ sung", match: (i) => i.status === "need_more_info" }
  ],
  "tat-ca": [
    { key: "pending", label: "Đang chờ xử lý", match: isPending },
    { key: "approved", label: "Đã duyệt", match: (i) => i.status === "approved" },
    { key: "completed", label: "Hoàn thành", match: (i) => i.status === "completed" },
    { key: "other", label: "Từ chối / hoãn / hủy", match: (i) => other.includes(i.status) }
  ]
};

const months = Array.from({ length: 12 }, (_, i) => i + 1);

export function FiList({
  items,
  mode,
  year,
  employeeId,
  onOpen
}: {
  items: FiSummary[];
  mode: FiListMode;
  year: number;
  employeeId: string;
  onOpen: (id: string) => void;
}) {
  const [term, setTerm] = useState("");
  const [org, setOrg] = useState("");
  const [month, setMonth] = useState("");
  const [group, setGroup] = useState("");

  const base = useMemo(
    () =>
      items.filter((item) =>
        mode === "cua-toi"
          ? isMine(item, employeeId)
          : mode === "duyet"
            ? isPending(item)
            : item.registration_year === year && item.status !== "draft"
      ),
    [items, mode, year, employeeId]
  );
  const groups = GROUPS[mode];
  const needle = fold(term);
  const narrowed = base.filter(
    (item) =>
      (!org || item.org_unit_id === org) &&
      (!month || item.registration_month === Number(month)) &&
      (!needle || fold([item.title, item.sk_code, item.author_name].join(" ")).includes(needle))
  );
  const active = groups.find((g) => g.key === group);
  const filtered = active ? narrowed.filter(active.match) : narrowed;
  const dirty = Boolean(term || org || month || group);

  if (!base.length)
    return (
      <EmptyState
        title={mode === "cua-toi" ? "Anh/chị chưa có SK-CTKT nào" : mode === "duyet" ? "Không có SK-CTKT chờ duyệt" : `Chưa có SK-CTKT năm ${year}`}
        description={mode === "cua-toi" ? "Bấm Đăng ký SK-CTKT ở góc trên để tạo phiếu." : "Danh sách sẽ hiện ở đây khi có sáng kiến mới."}
      />
    );

  return (
    <Widget className="grid gap-3">
      <div className="fi-chips" role="group" aria-label="Lọc theo trạng thái">
        {[{ key: "", label: "Tất cả", match: () => true } as Group, ...groups].map((g) => {
          const count = narrowed.filter(g.match).length;
          return (
            <button
              key={g.key || "all"}
              type="button"
              className="fi-chip focus-ring"
              aria-pressed={group === g.key}
              onClick={() => setGroup(g.key)}
            >
              {g.label}
              <span className="fi-chip-count">{count}</span>
            </button>
          );
        })}
      </div>
      <div className="fi-filterbar">
        <Input
          aria-label="Tìm sáng kiến"
          className="fi-filter-search"
          placeholder="Tìm mã FI, tên hoặc tác giả"
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          trailing={
            <span className="pr-3 text-[var(--text-soft)]">
              <Icon className="h-4 w-4" name="search" />
            </span>
          }
        />
        {mode !== "cua-toi" && (
          <Select aria-label="Đơn vị" className="fi-filter-select" value={org} onChange={(e) => setOrg(e.target.value)}>
            <option value="">Mọi đơn vị</option>
            {Object.entries(units).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </Select>
        )}
        {mode === "tat-ca" && (
          <Select
            aria-label="Tháng đăng ký"
            className="fi-filter-select"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          >
            <option value="">Cả năm</option>
            {months.map((n) => (
              <option key={n} value={n}>
                Tháng {n}
              </option>
            ))}
          </Select>
        )}
        {dirty && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setTerm("");
              setOrg("");
              setMonth("");
              setGroup("");
            }}
          >
            Xóa lọc
          </Button>
        )}
        <span className="fi-result" aria-live="polite">
          {filtered.length} SK-CTKT
        </span>
      </div>
      <FiRows
        key={[term, org, month, group].join("|")}
        items={filtered}
        onOpen={onOpen}
        empty="Không có SK-CTKT phù hợp bộ lọc."
      />
    </Widget>
  );
}
