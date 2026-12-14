"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { XuongShell } from "@/components/xuong/XuongShell";
import { WeeklySourcesTab } from "@/components/xuong/weekly/WeeklySourcesTab";
import { WeeklyTeamTab } from "@/components/xuong/weekly/WeeklyTeamTab";
import { WeeklyXuongTab } from "@/components/xuong/weekly/WeeklyXuongTab";
import { useXuongWorkspace } from "@/components/xuong/XuongWorkspace";
import type { XuongMe } from "@/hooks/useXuongMe";
import { cn } from "@/lib/ui";
import { getXuongToday } from "@/lib/xuong/permissions";
import { isIsoWeek } from "@/lib/xuong/weekly/week";

type TabKey = "doi" | "xuong" | "nguon";

interface TabDef {
  readonly key: TabKey;
  readonly label: string;
  readonly description: string;
}

const TABS: readonly TabDef[] = [
  { key: "doi", label: "Báo cáo đội", description: "Sổ công việc sống của đội: Đội trưởng / Tổ trưởng cập nhật trực tiếp → Đội trưởng chốt gửi Quản đốc → việc chưa xong tự chuyển qua tuần sau." },
  { key: "xuong", label: "Tổng quan Xưởng", description: "Tự cộng từ báo cáo các đội đã gửi trong tuần. Tổng hợp rà câu chữ → Quản đốc nhận xét, duyệt chốt & xuất Excel." },
  { key: "nguon", label: "Nguồn Sheet (dự phòng)", description: "Cấu hình Google Sheet dự phòng cho đội (nếu dùng)." }
];

const activeRoles = (me: XuongMe, today: string): string[] =>
  me.actor.roles.filter((role) => !role.validTo || role.validTo >= today).map((role) => role.role);

const visibleTabs = (me: XuongMe, today: string): readonly TabDef[] => {
  const roles = activeRoles(me, today);
  const xuong = roles.some((r) => r === "manager" || r === "deputy_manager" || r === "coordinator" || r === "unit_head");
  const admin = roles.includes("admin");
  const team = xuong || ["tbch", "tbhtdk", "tbdl"].includes(me.actor.unitId ?? "");
  return TABS.filter((tab) => (tab.key === "doi" ? team : tab.key === "xuong" ? xuong : xuong || admin));
};

const XuongWeeklyPage = (): React.ReactElement => {
  const { state: me } = useXuongWorkspace();
  const router = useRouter();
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
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [params, pathname, router]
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
              <nav aria-label="Màn báo cáo tuần" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 print:hidden">
                {tabs.map((item) => (
                  <button
                    aria-current={item.key === tab.key ? "page" : undefined}
                    className={cn(
                      "min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]",
                      item.key === tab.key
                        ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-contrast)]"
                        : "border-[var(--line)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                    )}
                    key={item.key}
                    onClick={() => navigate({ tab: item.key === tabs[0].key ? null : item.key })}
                    type="button"
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            ) : null}
            {tab.key === "doi" ? (
              <WeeklyTeamTab
                key={`${unitId ?? ""}-${week ?? ""}`}
                onChange={(patch) => navigate({ ...(patch.donVi ? { donVi: patch.donVi } : {}), ...(patch.tuan ? { tuan: patch.tuan } : {}) })}
                unitId={unitId}
                week={week}
              />
            ) : tab.key === "xuong" ? (
              <WeeklyXuongTab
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
