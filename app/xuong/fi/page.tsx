"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { V10PillTabs } from "@/components/v10/V10Visuals";
import { XuongShell } from "@/components/xuong/XuongShell";
import { Alert, Button, Dialog, SectionSkeleton } from "@/components/ui";
import { FiDashboard } from "@/components/xuong/fi/FiDashboard";
import { FiList } from "@/components/xuong/fi/FiList";
import { FiEditor } from "@/components/xuong/fi/FiEditor";
import { FiDetailDialog } from "@/components/xuong/fi/FiDetailDialog";
import { canRegister, fiRequest, isPending, isReviewer, type FiOverview } from "@/components/xuong/fi/model";
import { getXuongToday } from "@/lib/xuong/permissions";
import "./fi.css";

type TabKey = "cua-toi" | "duyet" | "tat-ca" | "dashboard";

const TABS: Readonly<Record<TabKey, { label: string; description: string }>> = {
  "cua-toi": { label: "SK-CTKT của tôi", description: "Sáng kiến, cải tiến kỹ thuật anh/chị là tác giả hoặc đăng ký hộ, mọi năm." },
  duyet: { label: "Duyệt SK-CTKT", description: "SK-CTKT đang chờ thẩm định, phê duyệt hoặc bổ sung, mọi năm." },
  "tat-ca": { label: "Tất cả SK-CTKT", description: "Tra cứu sáng kiến, cải tiến kỹ thuật theo năm đăng ký." },
  dashboard: { label: "FI Dashboard", description: "Ma trận FI theo tổ và tháng, đánh giá và phân bổ KHMT." }
};

const setParams = (patch: Readonly<Record<string, string | null>>) => {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  window.history.replaceState(null, "", url);
};

export default function FiPage() {
  const today = useMemo(() => getXuongToday(), []);
  const params = useSearchParams();
  const id = params?.get("id") ?? null;
  const yearParam = Number(params?.get("nam"));
  const year = Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= 2100 ? yearParam : Number(today.slice(0, 4));
  const [rev, setRev] = useState(0);
  const [data, setData] = useState<FiOverview>();
  const [error, setError] = useState("");
  const [registering, setRegistering] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fiRequest<FiOverview>("/?year=" + year, { signal: controller.signal })
      .then((d) => {
        if (controller.signal.aborted) return;
        setData(d);
        setError("");
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        setError(e.message);
        setData(undefined);
      });
    return () => controller.abort();
  }, [year, rev]);

  const reload = useCallback(() => setRev((v) => v + 1), []);
  const setId = useCallback((value: string | null) => setParams({ id: value }), []);

  const role = data?.role ?? "";
  const tabKeys: TabKey[] = [
    ...(canRegister(role) ? (["cua-toi"] as const) : []),
    ...(isReviewer(role) ? (["duyet"] as const) : []),
    "tat-ca",
    "dashboard"
  ];
  const tabParam = params?.get("tab") as TabKey | null;
  const tab: TabKey = tabParam && tabKeys.includes(tabParam) ? tabParam : tabKeys[0];
  const pendingCount = data ? data.items.filter(isPending).length : 0;

  const yearPicker = (
    <div
      aria-label="Chọn năm"
      className="inline-flex items-center gap-0.5 rounded-full border border-[var(--v10-card-border)] bg-[var(--v10-card)] p-0.5 shadow-sm outline outline-1 outline-[var(--v10-card-outer-ring)] backdrop-blur-md"
      role="group"
    >
      <button
        aria-label="Năm trước"
        className="focus-ring inline-flex h-7 w-7 items-center justify-center rounded-full text-[0.9375rem] font-semibold text-[var(--text-muted)] transition-colors hover:bg-[var(--v10-emerald-soft)] hover:text-[var(--foreground)]"
        onClick={() => setParams({ nam: String(year - 1) })}
        type="button"
      >
        ‹
      </button>
      <span className="v10-nowrap min-w-16 px-1.5 text-center text-[0.7812rem] font-semibold text-[var(--foreground)] tabular-nums">
        Năm {year}
      </span>
      <button
        aria-label="Năm sau"
        className="focus-ring inline-flex h-7 w-7 items-center justify-center rounded-full text-[0.9375rem] font-semibold text-[var(--text-muted)] transition-colors hover:bg-[var(--v10-emerald-soft)] hover:text-[var(--foreground)]"
        onClick={() => setParams({ nam: String(year + 1) })}
        type="button"
      >
        ›
      </button>
    </div>
  );

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      {(tab === "tat-ca" || tab === "dashboard") && yearPicker}
      {data && canRegister(data.role) && (
        <Button size="sm" onClick={() => setRegistering(true)}>
          <span aria-hidden="true" className="text-[0.9375rem] leading-none">+</span>
          Đăng ký SK-CTKT
        </Button>
      )}
    </div>
  );

  return (
    <XuongShell actions={actions} description={TABS[tab].description} title={TABS[tab].label}>
      {() => (
        <div className="fi">
          <V10PillTabs
            activeKey={tab}
            ariaLabel="Màn SK-CTKT"
            items={tabKeys.map((key) => ({
              key,
              label: key === "duyet" && pendingCount ? `${TABS[key].label} (${pendingCount})` : TABS[key].label
            }))}
            onChange={(key) => setParams({ tab: key === tabKeys[0] ? null : key })}
          />
          {error ? (
            <Alert tone="warning">
              <span>{error}</span>{" "}
              <button className="font-semibold underline" onClick={reload} type="button">
                Thử lại
              </button>
            </Alert>
          ) : !data ? (
            <SectionSkeleton label="Đang tải SK-CTKT…" rows={6} />
          ) : tab === "dashboard" ? (
            <FiDashboard key={year} data={data} year={year} today={today} onOpen={setId} onChange={reload} />
          ) : (
            <FiList
              key={tab}
              mode={tab}
              year={year}
              employeeId={data.employee_id}
              items={data.items}
              onOpen={setId}
            />
          )}
          {registering && data && (
            <Dialog
              className="fi sm:!max-w-xl"
              title="Đăng ký SK-CTKT"
              description="Sáng kiến, cải tiến kỹ thuật. Lưu bản nháp để sửa tiếp, hoặc gửi xét duyệt ngay."
              onClose={() => setRegistering(false)}
            >
              <FiEditor
                period={today.slice(0, 7)}
                authors={data.authors}
                employeeId={data.employee_id}
                onSaved={(key) => {
                  setRegistering(false);
                  reload();
                  setId(key);
                }}
                onCancel={() => setRegistering(false)}
              />
            </Dialog>
          )}
          {id && data && (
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
      )}
    </XuongShell>
  );
}
