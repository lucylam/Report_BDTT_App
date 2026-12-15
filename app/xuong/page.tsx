"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Icon, type IconName } from "@/components/ui";
import {
  getVietnameseGreeting,
  V10AreaTargetChart,
  V10KpiCard,
  V10GreetingHeader,
  V10SemiGaugeCard,
  type V10AreaPoint
} from "@/components/v10/V10Visuals";
import { XuongShell } from "@/components/xuong/XuongShell";
import type { AccessiblePortalModule } from "@/lib/portalModules";
import { WeeklyStatusBadge } from "@/components/xuong/weekly/parts";
import { getXuongToday } from "@/lib/xuong/permissions";
import { WEEKLY_TEAM_IDS } from "@/lib/xuong/weekly/template";
import type { WeeklyTeamResponse, WeeklyXuongResponse } from "@/lib/xuong/weekly/view";
import { weekLabel } from "@/lib/xuong/weekly/week";

const ACTIVE_XUONG_LINKS: readonly {
  readonly key: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly href: string;
  readonly icon: IconName;
}[] = [
  {
    key: "weekly",
    label: "Báo cáo tuần",
    shortLabel: "Báo cáo",
    description: "Sổ công việc sống, BDĐK theo Tổ chuyên môn và tổng hợp Xưởng.",
    href: "/xuong/bao-cao-tuan",
    icon: "chart"
  },
  {
    key: "leave",
    label: "Kế hoạch nghỉ phép",
    shortLabel: "Nghỉ phép",
    description: "Đăng ký, duyệt và theo dõi kế hoạch nghỉ phép theo tháng.",
    href: "/xuong/nghi-phep",
    icon: "calendar"
  },
  {
    key: "people",
    label: "Danh sách nhân sự",
    shortLabel: "Nhân sự",
    description: "Danh sách CBCNV, đơn vị công tác và vai trò trong Xưởng.",
    href: "/xuong/nhan-su",
    icon: "people"
  }
];

type OverviewFetchState =
  | { readonly kind: "idle" }
  | { readonly kind: "loading" }
  | { readonly kind: "xuong"; readonly data: WeeklyXuongResponse }
  | { readonly kind: "team"; readonly data: WeeklyTeamResponse }
  | { readonly kind: "none" };

const XuongHomeDashboard = ({
  fullName,
  unitId,
  unitName,
  title,
  employeeId,
  roles,
  modules
}: {
  readonly fullName: string;
  readonly unitId: string | null;
  readonly unitName: string | null;
  readonly title: string;
  readonly employeeId: string;
  readonly roles: readonly { readonly role: string; readonly scopeUnitId: string | null; readonly label: string; readonly validTo: string | null }[];
  readonly modules: readonly AccessiblePortalModule[];
}): React.ReactElement => {
  const today = getXuongToday();
  const activeRoles = roles.filter((r) => !r.validTo || r.validTo >= today).map((r) => r.role);
  const canSeeXuong = activeRoles.some((r) => r === "manager" || r === "deputy_manager" || r === "coordinator" || r === "unit_head");
  const isTeamMember = unitId ? WEEKLY_TEAM_IDS.includes(unitId as (typeof WEEKLY_TEAM_IDS)[number]) : false;
  const canLoadWeekly = canSeeXuong || isTeamMember;
  const [overview, setOverview] = useState<OverviewFetchState>({ kind: canLoadWeekly ? "loading" : "none" });

  useEffect(() => {
    if (!canLoadWeekly) return;
    let cancelled = false;
    const url = canSeeXuong ? "/api/xuong/bao-cao-tuan/xuong" : "/api/xuong/bao-cao-tuan";
    void fetch(url, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json().catch(() => null)) as (WeeklyXuongResponse | WeeklyTeamResponse | null);
      })
      .then((payload) => {
        if (cancelled) return;
        if (!payload) {
          setOverview({ kind: "none" });
          return;
        }
        if ("teams" in payload && "view" in payload) {
          setOverview({ kind: "xuong", data: payload as WeeklyXuongResponse });
        } else if ("selectedUnit" in payload) {
          setOverview({ kind: "team", data: payload as WeeklyTeamResponse });
        } else {
          setOverview({ kind: "none" });
        }
      })
      .catch(() => {
        if (!cancelled) setOverview({ kind: "none" });
      });

    return () => {
      cancelled = true;
    };
  }, [canLoadWeekly, canSeeXuong]);

  const metrics = (() => {
    if (overview.kind === "xuong") {
      const { data } = overview;
      const v = data.view;
      const sentCount = data.teams.filter((t) => t.status === "pending" || t.status === "approved").length;
      const openBacklog = v.backlog.total;
      const monthSeries = v.year.months.map<V10AreaPoint>((m) => ({
        label: `T${Number(m.thang.slice(-2)) || m.thang}`,
        actual: m.th,
        target: m.kh
      }));
      const spark = v.year.months.map((m) => Math.round(m.pct));
      const pmPct = v.bddk.pct;
      return {
        week: data.week,
        pmValue: `${pmPct.toFixed(1)}%`,
        pmSub: `${v.bddk.th}/${v.bddk.kh}`,
        pmDelta: v.bddk.pace.label,
        pmTone: (v.bddk.pace.tone === "good" ? "positive" : v.bddk.pace.tone === "warn" ? "warning" : "danger") as "positive" | "warning" | "danger",
        pmSpark: spark.length >= 2 ? spark : [40, 48, 52, 60, pmPct || 65],
        scdxValue: v.scdx.pct === null ? "—" : `${v.scdx.pct.toFixed(1)}%`,
        scdxSub: `${v.scdx.dat}/${v.scdx.total} đạt`,
        scdxDelta: v.notOk.length > 0 ? `${v.notOk.length} hạng mục K.Đạt` : "Ổn định",
        scdxTone: (v.notOk.length > 0 ? "warning" : "positive") as "positive" | "warning",
        backlogValue: `${openBacklog}`,
        backlogDelta: openBacklog > 0 ? "Cần theo dõi" : "Không có tồn đọng",
        backlogTone: (openBacklog > 3 ? "warning" : "positive") as "positive" | "warning",
        statusValue: `${sentCount}/${data.teams.length}`,
        statusDelta: data.prReport?.status === "da_gui" ? "Đã chốt Xưởng" : data.prReport?.status === "cho_qd" ? "Chờ Quản đốc" : "Đang tổng hợp",
        statusTone: (sentCount === data.teams.length ? "positive" : "neutral") as "positive" | "neutral",
        areaPoints: monthSeries,
        gaugePct: pmPct,
        gaugeRows: [
          { label: "Đã thực hiện", value: `${v.bddk.th} đầu mục`, highlight: true },
          { label: "Kế hoạch tháng", value: `${v.bddk.kh} đầu mục` },
          { label: "Còn lại trong tháng", value: `${Math.max(0, v.bddk.kh - v.bddk.th)} đầu mục` }
        ],
        teams: data.teams
      };
    }

    if (overview.kind === "team") {
      const { data } = overview;
      const v = data.view;
      const pmPct = v?.bddk.pct ?? null;
      const scdxPct = v?.scdx.pct ?? null;
      const openTasks = (data.tasks ?? []).filter((t) => t.state === "mo").length;
      const monthSeries = (v?.year.months ?? []).map<V10AreaPoint>((m) => ({
        label: `T${Number(m.thang.slice(-2)) || m.thang}`,
        actual: m.th,
        target: m.kh
      }));
      const spark = (v?.year.months ?? []).map((m) => Math.round(m.pct));
      return {
        week: data.week,
        pmValue: pmPct === null ? "—" : `${pmPct.toFixed(1)}%`,
        pmSub: v ? `${v.bddk.th}/${v.bddk.kh}` : undefined,
        pmDelta: v?.bddk.pace.label ?? "Chưa có số liệu",
        pmTone: (v?.bddk.pace.tone === "good" ? "positive" : v?.bddk.pace.tone === "warn" ? "warning" : "neutral") as "positive" | "warning" | "neutral",
        pmSpark: spark.length >= 2 ? spark : [35, 44, 51, 58, pmPct ?? 62],
        scdxValue: scdxPct === null ? "—" : `${scdxPct.toFixed(1)}%`,
        scdxSub: v && v.scdx.total !== null ? `${v.scdx.dat}/${v.scdx.total} đạt` : undefined,
        scdxDelta: v && v.notOk.length > 0 ? `${v.notOk.length} K.Đạt` : "Ổn định",
        scdxTone: (v && v.notOk.length > 0 ? "warning" : "positive") as "positive" | "warning",
        backlogValue: `${openTasks}`,
        backlogDelta: openTasks > 0 ? "Việc đang mở trên Sổ sống" : "Đã xử lý hết",
        backlogTone: (openTasks > 5 ? "warning" : "positive") as "positive" | "warning",
        statusValue: data.report?.status === "approved" ? "Đã duyệt" : data.report?.status === "pending" ? "Chờ QĐ" : data.report?.status === "returned" ? "Trả lại" : "Bản nháp",
        statusDelta: weekLabel(data.week),
        statusTone: (data.report?.status === "approved" ? "positive" : data.report?.status === "returned" ? "danger" : "neutral") as "positive" | "danger" | "neutral",
        areaPoints: monthSeries,
        gaugePct: pmPct,
        gaugeRows: [
          { label: "Đã thực hiện", value: `${v?.bddk.th ?? 0} đầu mục`, highlight: true },
          { label: "Kế hoạch tháng", value: `${v?.bddk.kh ?? 0} đầu mục` },
          { label: "Còn lại", value: `${Math.max(0, (v?.bddk.kh ?? 0) - (v?.bddk.th ?? 0))} đầu mục` }
        ],
        teams: null
      };
    }

    return null;
  })();

  return (
    <div className="space-y-5">
      <V10GreetingHeader
        greeting={getVietnameseGreeting(fullName)}
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{employeeId}</Badge>
            <Badge tone="primary">{unitName ?? title}</Badge>
          </div>
        }
        subtitle={
          metrics
            ? `Tổng quan vận hành Xưởng Điều khiển · ${weekLabel(metrics.week)}`
            : `${title} · Cổng quản lý Xưởng Điều khiển`
        }
      />

      {metrics ? (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
            <V10KpiCard
              deltaLabel={metrics.pmDelta}
              deltaTone={metrics.pmTone}
              href="/xuong/bao-cao-tuan"
              icon="chart"
              index={0}
              label="Tiến độ BDĐK tháng"
              sparkline={metrics.pmSpark}
              subValue={metrics.pmSub}
              value={metrics.pmValue}
            />
            <V10KpiCard
              deltaLabel={metrics.scdxDelta}
              deltaTone={metrics.scdxTone}
              href="/xuong/bao-cao-tuan"
              icon="check"
              index={1}
              label="Tỷ lệ SCĐX đạt"
              sparkline={[72, 76, 74, 82, 86, 90, 92]}
              subValue={metrics.scdxSub}
              value={metrics.scdxValue}
            />
            <V10KpiCard
              deltaLabel={metrics.backlogDelta}
              deltaTone={metrics.backlogTone}
              href="/xuong/bao-cao-tuan"
              icon="list"
              index={2}
              label="Việc mở / Tồn đọng"
              sparkline={[14, 12, 11, 9, 10, 8, Number(metrics.backlogValue) || 6]}
              value={metrics.backlogValue}
            />
            <V10KpiCard
              deltaLabel={metrics.statusDelta}
              deltaTone={metrics.statusTone}
              href="/xuong/bao-cao-tuan"
              icon="workorder"
              index={3}
              label="Báo cáo tuần"
              sparkline={[20, 40, 60, 80, 100]}
              value={metrics.statusValue}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <V10AreaTargetChart
              actualLabel="Thực hiện"
              className="xl:col-span-8"
              points={metrics.areaPoints}
              subtitle="Diễn biến BDĐK lũy kế theo các tháng trong năm"
              targetLabel="Kế hoạch"
              title="Thực hiện vs Kế hoạch BDĐK"
            />
            <V10SemiGaugeCard
              centerLabel="Hoàn thành tháng"
              className="xl:col-span-4"
              percent={metrics.gaugePct}
              rows={metrics.gaugeRows}
              subtitle="Chỉ số tiến độ tháng hiện tại"
              title="Mục tiêu BDĐK tháng"
            />
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-3">
          <V10KpiCard
            deltaLabel="Đang hoạt động"
            deltaTone="positive"
            href="/xuong/nghi-phep"
            icon="calendar"
            index={0}
            label="Kế hoạch nghỉ phép"
            sparkline={[40, 52, 58, 66, 74]}
            value="Mở"
          />
          <V10KpiCard
            deltaLabel="55 CBCNV · 5 đơn vị"
            deltaTone="neutral"
            href="/xuong/nhan-su"
            icon="people"
            index={1}
            label="Danh sách nhân sự"
            sparkline={[50, 52, 53, 55, 55]}
            value="55"
          />
          <V10KpiCard
            deltaLabel={unitName ?? "Xưởng Điều khiển"}
            deltaTone="positive"
            href="/xuong/bao-cao-tuan"
            icon="chart"
            index={2}
            label="Báo cáo tuần"
            sparkline={[45, 55, 68, 72, 85]}
            value="Xem"
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {metrics?.teams ? (
          <section className="v10-card p-5 xl:col-span-7">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--foreground)]">Tiến độ các đội trong tuần</h2>
                <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">Cập nhật tự động từ báo cáo tuần từng đội</p>
              </div>
              <Link className="text-[12.5px] font-semibold text-[var(--v10-emerald-strong)] no-underline hover:underline" href="/xuong/bao-cao-tuan?tab=xuong">
                Xem tổng hợp →
              </Link>
            </div>
            <div className="divide-y divide-[var(--v10-card-outer-ring)]">
              {metrics.teams.map((t) => (
                <Link
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm no-underline transition-colors hover:bg-[var(--surface-muted)]/50"
                  href={`/xuong/bao-cao-tuan?donVi=${t.unitId}&tuan=${metrics.week}`}
                  key={t.unitId}
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--foreground)]">{t.name}</p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      BDĐK: {t.bddkPct === null ? "—" : `${t.bddkPct.toFixed(1)}%`} · SCĐX: {t.scdxPct === null ? "—" : `${t.scdxPct.toFixed(1)}%`} · Tồn đọng: {t.backlog}
                    </p>
                  </div>
                  <WeeklyStatusBadge status={t.status} />
                </Link>
              ))}
            </div>
          </section>
        ) : (
          <section className="v10-card p-5 xl:col-span-7">
            <h2 className="text-[15px] font-semibold text-[var(--foreground)]">Hồ sơ & Phân quyền của bạn</h2>
            <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">Thông tin đồng bộ từ hệ thống nhân sự Xưởng</p>
            <dl className="mt-4 grid gap-3.5 sm:grid-cols-2">
              <div className="v10-subcard p-3.5">
                <dt className="text-[12px] font-medium text-[var(--text-soft)]">Đơn vị công tác</dt>
                <dd className="mt-1 text-[14px] font-semibold text-[var(--foreground)]">{unitName ?? "Chưa phân công"}</dd>
              </div>
              <div className="v10-subcard p-3.5">
                <dt className="text-[12px] font-medium text-[var(--text-soft)]">Vai trò được cấp</dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  <Badge tone="neutral">CBCNV</Badge>
                  {roles.map((item) => (
                    <Badge key={`${item.role}-${item.scopeUnitId ?? "all"}`} tone="primary">
                      {item.label}
                    </Badge>
                  ))}
                </dd>
              </div>
            </dl>
          </section>
        )}

        <section className="v10-card hidden p-5 lg:block xl:col-span-5">
          <h2 className="text-[15px] font-semibold text-[var(--foreground)]">Truy cập nhanh</h2>
          <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">Các phân hệ và nhiệm vụ của Xưởng Điều khiển</p>
          <ul className="mt-3 space-y-2.5">
            {[
              ...ACTIVE_XUONG_LINKS.map((item) => ({ ...item, disabled: false })),
              ...modules
                .filter((m) => m.key !== "xuong" && m.href && !m.href.startsWith("/xuong"))
                .map((m) => ({
                  key: `module-${m.key}`,
                  label: m.key === "bdtt" ? "Bảo dưỡng tổng thể (BDTT)" : m.label,
                  description: m.description,
                  href: m.href,
                  icon: m.icon,
                  disabled: m.key === "bdtt" || m.key === "am"
                }))
            ].map((item) => (
              <li key={item.key}>
                {item.disabled ? (
                  <div
                    aria-disabled="true"
                    className="v10-subcard flex cursor-not-allowed select-none items-center gap-3 p-3 opacity-45"
                    title="Tính năng đang hoàn thiện"
                  >
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--v10-emerald-soft)] text-[var(--v10-emerald-strong)]">
                      <Icon className="h-4 w-4" name={item.icon} strokeWidth={1.85} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-semibold text-[var(--foreground)]">{item.label}</span>
                      <span className="mt-0.5 block text-[12px] text-[var(--text-muted)]">{item.description}</span>
                    </span>
                    <Badge tone="neutral">Sắp mở</Badge>
                  </div>
                ) : (
                  <Link
                    className="v10-subcard v10-subcard-interactive focus-ring flex items-center gap-3 p-3 no-underline"
                    href={item.href}
                  >
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--v10-emerald-soft)] text-[var(--v10-emerald-strong)]">
                      <Icon className="h-4 w-4" name={item.icon} strokeWidth={1.85} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-semibold text-[var(--foreground)]">{item.label}</span>
                      <span className="mt-0.5 block text-[12px] text-[var(--text-muted)]">{item.description}</span>
                    </span>
                    <Icon className="h-4 w-4 -rotate-90 text-[var(--text-soft)]" name="chevronDown" />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
};

const XuongHomePage = (): React.ReactElement => {
  return (
    <XuongShell
      hideDefaultHeader
      primaryAction={
        <Link className="v10-cta-pill focus-ring" href="/xuong/bao-cao-tuan">
          <Icon className="h-4 w-4" name="chart" strokeWidth={1.85} />
          <span>Mở Báo cáo tuần</span>
        </Link>
      }
      title="Tổng quan Xưởng Điều khiển"
    >
      {(me, modules) => (
        <XuongHomeDashboard
          employeeId={me.actor.employeeId}
          fullName={me.actor.fullName}
          modules={modules}
          roles={me.actor.roles}
          title={me.actor.title}
          unitId={me.actor.unitId}
          unitName={me.actor.unitName}
        />
      )}
    </XuongShell>
  );
};

export default XuongHomePage;
