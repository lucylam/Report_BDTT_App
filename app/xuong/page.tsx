"use client";

import Link from "next/link";
import { Badge, Icon, Widget, WidgetHeader, type IconName } from "@/components/ui";
import { XuongShell } from "@/components/xuong/XuongShell";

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
    key: "people",
    label: "Danh sách nhân sự",
    shortLabel: "Nhân sự",
    description: "Danh sách CBCNV, đơn vị công tác và vai trò trong Xưởng.",
    href: "/xuong/nhan-su",
    icon: "people"
  },
  {
    key: "leave",
    label: "Kế hoạch nghỉ phép",
    shortLabel: "Nghỉ phép",
    description: "Đăng ký, duyệt và theo dõi kế hoạch nghỉ phép theo tháng.",
    href: "/xuong/nghi-phep",
    icon: "calendar"
  }
];

const XuongHomePage = (): React.ReactElement => {
  return (
    <XuongShell title="Cổng vận hành Xưởng Điều khiển">
      {(me) => (
        <>
          <Widget variant="flat">
            <WidgetHeader variant="flat" subtitle={`${me.actor.employeeId} · ${me.actor.title}`} title={me.actor.fullName} />
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-sm font-semibold text-[var(--text-soft)]">Đơn vị</dt>
                <dd className="mt-1 font-semibold text-[var(--foreground)]">{me.actor.unitName ?? "Chưa phân công"}</dd>
              </div>
              <div>
                <dt className="text-sm font-semibold text-[var(--text-soft)]">Vai trò</dt>
                <dd className="mt-1 flex flex-wrap gap-1">
                  <Badge tone="neutral">CBCNV</Badge>
                  {me.actor.roles.map((item) => (
                    <Badge key={`${item.role}-${item.scopeUnitId ?? "all"}`} tone="primary">
                      {item.label}
                      {item.validTo ? ` · đến ${item.validTo.split("-").reverse().join("/")}` : ""}
                    </Badge>
                  ))}
                </dd>
              </div>
            </dl>
          </Widget>

          <Widget variant="flat">
            <WidgetHeader title="Chức năng đang mở" variant="flat" />
            <ul className="grid gap-2 sm:grid-cols-3">
              {ACTIVE_XUONG_LINKS.map((item) => (
                <li key={item.key}>
                  <Link
                    className="focus-ring pressable flex min-h-16 items-center gap-3 rounded-xl border border-[var(--line)] p-3 no-underline hover:bg-[var(--surface-muted)]"
                    href={item.href}
                  >
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary-strong)]">
                      <Icon name={item.icon} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 font-semibold text-[var(--foreground)]">
                        {item.label} <Badge tone="neutral">{item.shortLabel}</Badge>
                      </span>
                      <span className="mt-0.5 block text-sm text-[var(--text-muted)]">{item.description}</span>
                    </span>
                    <Icon className="-rotate-90 text-[var(--text-muted)]" name="chevronDown" />
                  </Link>
                </li>
              ))}
            </ul>
          </Widget>
        </>
      )}
    </XuongShell>
  );
};

export default XuongHomePage;
