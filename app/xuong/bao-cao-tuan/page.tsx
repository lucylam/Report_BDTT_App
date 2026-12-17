"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { V10PillTabs } from "@/components/v10/V10Visuals";
import { XuongShell } from "@/components/xuong/XuongShell";
import { WeeklySourcesTab } from "@/components/xuong/weekly/WeeklySourcesTab";
import { WeeklyTeamTab } from "@/components/xuong/weekly/WeeklyTeamTab";
import { WeeklyXuongTab } from "@/components/xuong/weekly/WeeklyXuongTab";
import { useXuongWorkspace } from "@/components/xuong/XuongWorkspace";
import type { XuongMe } from "@/hooks/useXuongMe";
import { getXuongToday } from "@/lib/xuong/permissions";
import { isIsoWeek } from "@/lib/xuong/weekly/week";

type TabKey = "doi" | "xuong" | "gdnm" | "nguon";

interface TabDef {
  readonly key: TabKey;
  readonly label: string;
  readonly description: string;
}

const TABS: readonly TabDef[] = [
  { key: "doi", label: "Báo cáo đội", description: "Sổ công việc sống hàng tuần của đội chuyên môn." },
  { key: "xuong", label: "Tổng quan Xưởng", description: "Tổng hợp tự động từ báo cáo các đội đã gửi trong tuần." },
  { key: "gdnm", label: "Báo cáo gửi GĐNM", description: "Xem toàn bộ báo cáo của Xưởng và tải ảnh PNG để gửi Ban Giám đốc Nhà máy." },
  { key: "nguon", label: "Nguồn Sheet (dự phòng)", description: "Cấu hình Google Sheet dự phòng cho đội (nếu dùng)." }
];

const activeRoles = (me: XuongMe, today: string): string[] =>
  me.actor.roles.filter((role) => !role.validTo || role.validTo >= today).map((role) => role.role);

const visibleTabs = (me: XuongMe, today: string): readonly TabDef[] => {
  const roles = activeRoles(me, today);
  const xuong = roles.some((r) => r === "manager" || r === "deputy_manager" || r === "coordinator" || r === "unit_head");
  const admin = roles.includes("admin");
  const team = xuong || ["tbch", "tbhtdk", "tbdl"].includes(me.actor.unitId ?? "");
  // 17/12/2026: mọi CBCNV xem Tổng quan Xưởng (chỉ tuần Quản đốc đã duyệt, chỉ đọc).
  const staff = xuong || Boolean(me.actor.unitId);
  return TABS.filter((tab) => (tab.key === "doi" ? team : tab.key === "xuong" || tab.key === "gdnm" ? staff : xuong || admin));
};

const XuongWeeklyPage = (): React.ReactElement => {
  const { state: me } = useXuongWorkspace();
  const pathname = usePathname() ?? "/xuong/bao-cao-tuan";
  const params = useSearchParams();
  const today = useMemo(() => getXuongToday(), []);
  const tuanParam = params.get("tuan");
  const week = tuanParam && isIsoWeek(tuanParam) ? tuanParam : null;
  const unitId = params.get("donVi");

  const navigate = useCallback(
    (patch: Readonly<Record<string, string | null>>): void => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === null) next.delete(key);
        else next.set(key, value);
      }
      const query = next.toString();
      // Chỉ đổi tham số trên URL: dùng History API (Next đồng bộ useSearchParams).
      // router.replace bị kẹt trên bản build khi trang mở sẵn với ?donVi=... (không chuyển được đội).
      window.history.replaceState(null, "", query ? `${pathname}?${query}` : pathname);
    },
    [params, pathname]
  );

  const readyMe = me.status === "ready" ? me.me : null;
  const tabs = readyMe ? visibleTabs(readyMe, today) : TABS.slice(0, 1);
  const wanted = (params.get("tab") ?? "") as TabKey;
  const tab = tabs.find((item) => item.key === wanted) ?? tabs[0] ?? TABS[0];

  return (
    <XuongShell description={tab.description} title={tab.label}>
      {() =>
        tabs.length === 0 ? (
          <p className="text-base">Đơn vị của bạn không lập báo cáo tuần. Theo mẫu hiện tại chỉ 3 đội lập báo cáo tuần gửi Quản đốc.</p>
        ) : (
          <>
            {tabs.length > 1 ? (
              <div className="print:hidden">
                <V10PillTabs
                  activeKey={tab.key}
                  ariaLabel="Màn báo cáo tuần"
                  items={tabs.map((item) => ({ key: item.key, label: item.label }))}
                  onChange={(key) => navigate({ tab: key === tabs[0].key ? null : key })}
                />
              </div>
            ) : null}
            {tab.key === "doi" ? (
              <WeeklyTeamTab
                key={`${unitId ?? ""}-${week ?? ""}`}
                onChange={(patch) => navigate({ ...(patch.donVi !== undefined ? { donVi: patch.donVi } : {}), ...(patch.tuan !== undefined ? { tuan: patch.tuan } : {}) })}
                unitId={unitId}
                week={week}
              />
            ) : tab.key === "xuong" || tab.key === "gdnm" ? (
              <WeeklyXuongTab
                key={week ?? "latest"}
                forDirector={tab.key === "gdnm"}
                onOpenReport={() => navigate({ tab: "gdnm" })}
                onOpenTeam={(id, w) => navigate({ tab: tabs[0].key === "doi" ? null : "doi", donVi: id, tuan: w })}
                onWeek={(w) => navigate({ tuan: w })}
                week={week}
              />
            ) : (
              <WeeklySourcesTab />
            )}
          </>
        )
      }
    </XuongShell>
  );
};

export default XuongWeeklyPage;
