"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { XuongShell } from "@/components/xuong/XuongShell";
import { FiDashboard } from "@/components/xuong/fi/FiDashboard";
import { FiList } from "@/components/xuong/fi/FiList";
import { FiEditor } from "@/components/xuong/fi/FiEditor";
import { FiDetailDialog } from "@/components/xuong/fi/FiDetailDialog";
import { fiRequest, type FiOverview } from "@/components/xuong/fi/model";
import { getXuongToday } from "@/lib/xuong/permissions";
import "./fi.css";

function Workspace() {
  const today = getXuongToday(),
    params = useSearchParams();
  const id = params?.get("id") ?? null;
  const setId = (value: string | null) => {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set("id", value);
    else url.searchParams.delete("id");
    window.history.replaceState(null, "", url);
  };
  const [tab, setTab] = useState("Lịch sử");
  const [year, setYear] = useState(Number(today.slice(0, 4))),
    [rev, setRev] = useState(0);
  const [data, setData] = useState<FiOverview>(),
    [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fiRequest<FiOverview>("/?year=" + year, { signal: controller.signal })
      .then((d) => {
        if (!controller.signal.aborted) {
          setData(d);
          setError("");
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message);
          setData(undefined);
        }
      });
    return () => controller.abort();
  }, [year, rev]);
  const reload = () => setRev((v) => v + 1);
  if (error)
    return (
      <div role="alert">
        {error} <button onClick={reload}>Thử lại</button>
      </div>
    );
  if (!data) return <p role="status">Đang tải sáng kiến…</p>;
  const tabs =
    data.role === "workshop_leader"
      ? ["Lịch sử", "FI Dashboard"]
      : ["Đăng ký", "Xét duyệt", "Lịch sử", "FI Dashboard"];
  return (
    <div className="fi">
      <nav className="fi-tabs" aria-label="Chức năng FI">
        {tabs.map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>
      {tab === "Đăng ký" ? (
        <section className="fi-panel v10-card">
          <h2>Đăng ký sáng kiến</h2>
          <FiEditor
            period={today.slice(0, 7)}
            authors={data.authors}
            employeeId={data.employee_id}
            onSaved={(key) => {
              setTab("Lịch sử");
              reload();
              setId(key);
            }}
            onCancel={() => setTab("Lịch sử")}
          />
        </section>
      ) : tab === "FI Dashboard" ? (
        <>
          <label>
            Năm{" "}
            <input
              type="number"
              min={2000}
              max={2100}
              defaultValue={year}
              onBlur={(e) => {
                const n = Number(e.target.value);
                if (Number.isInteger(n) && n >= 2000 && n <= 2100) setYear(n);
                else e.target.value = String(year);
              }}
            />
          </label>
          <FiDashboard key={year} data={data} year={year} today={today} onOpen={setId} onChange={reload} />
        </>
      ) : (
        <FiList
          key={tab}
          title={tab === "Xét duyệt" ? "Xét duyệt sáng kiến" : "Tra cứu sáng kiến"}
          review={tab === "Xét duyệt"}
          items={data.items}
          onOpen={setId}
        />
      )}
      {id && (
        <FiDetailDialog
          key={id}
          id={id}
          overview={data}
          today={today}
          onClose={() => setId(null)}
          onChange={reload}
        />
      )}
    </div>
  );
}
export default function FiPage() {
  return <XuongShell title="Sáng kiến cải tiến FI">{() => <Workspace />}</XuongShell>;
}
