"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { V10PillTabs } from "@/components/v10/V10Visuals";
import { XuongShell } from "@/components/xuong/XuongShell";
import { LeaveAnnexTab } from "@/components/xuong/leave/LeaveAnnexTab";
import { LeaveApprovalTab } from "@/components/xuong/leave/LeaveApprovalTab";
import { LeaveConfigTab } from "@/components/xuong/leave/LeaveConfigTab";
import { LeaveLookupTab } from "@/components/xuong/leave/LeaveLookupTab";
import { LeavePlanTab } from "@/components/xuong/leave/LeavePlanTab";
import { useXuongWorkspace } from "@/components/xuong/XuongWorkspace";
import type { XuongMe } from "@/hooks/useXuongMe";
import { defaultPlanMonth, isMonthKey, monthLabel, shiftMonth, type MonthKey } from "@/lib/xuong/leave/calendar";
import { getXuongToday } from "@/lib/xuong/permissions";

type TabKey = "bang" | "duyet" | "tra-cuu" | "phu-luc" | "danh-muc";

interface TabDef {
  readonly key: TabKey;
  readonly label: string;
  readonly description: string;
}

const TABS: readonly TabDef[] = [
  { key: "bang", label: "Bảng tháng", description: "CBCNV điền dòng của mình → xác nhận → trưởng đơn vị duyệt → Quản đốc duyệt → bảng khóa." },
  { key: "duyet", label: "Duyệt", description: "Tình trạng 5 đơn vị trong tháng, lỗi cần sửa và đề nghị đổi chờ xử lý." },
  { key: "tra-cuu", label: "Tra cứu khi duyệt", description: "Duyệt đơn trên app công ty: gõ tên, chọn ngày, thấy ngay có trong kế hoạch hay không." },
  { key: "phu-luc", label: "Phụ lục tờ trình", description: "Xem trước đúng như in, điền số tờ trình, Xuất PDF đính kèm tờ trình eOffice." },
  { key: "danh-muc", label: "Danh mục & quỹ phép", description: "Ký hiệu chấm công, ngày lễ, quỹ phép năm và điều chỉnh (code tự tính số còn lại)." }
];

const visibleTabs = (me: XuongMe, today: string): readonly TabDef[] => {
  const active = me.actor.roles.filter((role) => !role.validTo || role.validTo >= today).map((role) => role.role);
  const leadOrManager = active.some((role) => role === "manager" || role === "deputy_manager" || role === "unit_head");
  const annex = leadOrManager || active.includes("coordinator");
  return TABS.filter((tab) => {
    if (tab.key === "duyet" || tab.key === "tra-cuu") return leadOrManager;
    if (tab.key === "phu-luc") return annex;
    return true;
  });
};

const XuongLeavePage = (): React.ReactElement => {
  const { state: me } = useXuongWorkspace();
  const router = useRouter();
  const pathname = usePathname() ?? "/xuong/nghi-phep";
  const params = useSearchParams();
  const today = useMemo(() => getXuongToday(), []);
  const thang = params.get("thang");
  const month: MonthKey = thang && isMonthKey(thang) ? thang : defaultPlanMonth(today);
  const unitId = params.get("donVi");
  const tabParam = (params.get("tab") ?? "bang") as TabKey;

  const navigate = useCallback(
    (patch: Readonly<Record<string, string | null>>): void => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === null) next.delete(key);
        else next.set(key, value);
      }
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [params, pathname, router]
  );

  const readyMe = me.status === "ready" ? me.me : null;
  const tabs = readyMe ? visibleTabs(readyMe, today) : TABS.slice(0, 1);
  const tab = tabs.find((item) => item.key === tabParam) ?? tabs[0];

  const monthPicker =
    tab.key === "tra-cuu" ? null : (
      <div
        aria-label="Chọn tháng"
        className="inline-flex items-center gap-0.5 rounded-full border border-[var(--v10-card-border)] bg-[var(--v10-card)] p-0.5 shadow-sm outline outline-1 outline-[var(--v10-card-outer-ring)] backdrop-blur-md"
        role="group"
      >
        <button
          aria-label="Tháng trước"
          className="focus-ring inline-flex h-7 w-7 items-center justify-center rounded-full text-[15px] font-semibold text-[var(--text-muted)] transition-colors hover:bg-[var(--v10-emerald-soft)] hover:text-[var(--foreground)]"
          onClick={() => navigate({ thang: shiftMonth(month, -1) })}
          type="button"
        >
          ‹
        </button>
        <span className="v10-nowrap min-w-20 px-1.5 text-center text-[12.5px] font-semibold text-[var(--foreground)] tabular-nums">
          Tháng {monthLabel(month)}
        </span>
        <button
          aria-label="Tháng sau"
          className="focus-ring inline-flex h-7 w-7 items-center justify-center rounded-full text-[15px] font-semibold text-[var(--text-muted)] transition-colors hover:bg-[var(--v10-emerald-soft)] hover:text-[var(--foreground)]"
          onClick={() => navigate({ thang: shiftMonth(month, 1) })}
          type="button"
        >
          ›
        </button>
      </div>
    );

  return (
    <XuongShell
      actions={monthPicker}
      description={tab.description}
      title={tab.label}
    >
      {() => (
        <>
          <div className="print:hidden">
            <V10PillTabs
              activeKey={tab.key}
              ariaLabel="Màn nghỉ phép"
              items={tabs.map((item) => ({ key: item.key, label: item.label }))}
              onChange={(key) => navigate({ tab: key === "bang" ? null : key })}
            />
          </div>
          {tab.key === "bang" ? (
            <LeavePlanTab
              key={`${month}-${unitId ?? ""}`}
              month={month}
              onOpenAnnex={(id) => navigate({ tab: "phu-luc", donVi: id })}
              onUnitChange={(id) => navigate({ donVi: id })}
              unitId={unitId}
            />
          ) : tab.key === "duyet" ? (
            <LeaveApprovalTab
              month={month}
              onOpenAnnex={(id) => navigate({ tab: "phu-luc", donVi: id })}
              onOpenUnit={(id) => navigate({ tab: null, donVi: id })}
            />
          ) : tab.key === "tra-cuu" ? (
            <LeaveLookupTab />
          ) : tab.key === "phu-luc" ? (
            <LeaveAnnexTab key={`${month}-${unitId ?? ""}`} month={month} onUnitChange={(id) => navigate({ donVi: id })} unitId={unitId} />
          ) : (
            <LeaveConfigTab month={month} />
          )}
        </>
      )}
    </XuongShell>
  );
};

export default XuongLeavePage;
