"use client";

import Link from "next/link";
import { Badge, Icon, SectionSkeleton, Widget, WidgetHeader } from "@/components/ui";
import { XuongShell } from "@/components/xuong/XuongShell";
import { useXuongMe } from "@/hooks/useXuongMe";
import { PORTAL_HOME_HREF } from "@/lib/xuong/navigation";

const XuongHomePage = (): React.ReactElement => {
  const state = useXuongMe();

  return (
    <XuongShell
      state={state}
      title="Tổng quan"
    >
      {(me, modules) => (
        <>
          <Widget variant="flat">
            <WidgetHeader title="Việc cần làm" variant="flat" />
            <p className="text-sm text-[var(--text-muted)]">Chưa có việc cần xử lý.</p>
          </Widget>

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
            <WidgetHeader title="Công tác được cấp" variant="flat" />
            {modules.length === 0 ? (
              <SectionSkeleton label="Đang tải công tác…" rows={2} trackProgress={false} variant="chips" />
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {modules.map((module) => (
                  <li key={module.key}>
                    <Link
                      className="focus-ring pressable flex min-h-16 items-center gap-3 rounded-xl border border-[var(--line)] p-3 no-underline hover:bg-[var(--surface-muted)]"
                      href={module.href}
                    >
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary-strong)]">
                        <Icon name={module.icon} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2 font-semibold text-[var(--foreground)]">
                          {module.label} <Badge tone="neutral">{module.shortLabel}</Badge>
                        </span>
                        <span className="mt-0.5 block text-sm text-[var(--text-muted)]">{module.description}</span>
                      </span>
                      <Icon className="-rotate-90 text-[var(--text-muted)]" name="chevronDown" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Widget>

          <p className="text-sm text-[var(--text-muted)]">
            Số liệu điều hành BDTT, AM trong ngày:{" "}
            <Link className="font-semibold text-[var(--primary-strong)]" href={PORTAL_HOME_HREF}>Mở bảng điều hành chung</Link>.
          </p>
        </>
      )}
    </XuongShell>
  );
};

export default XuongHomePage;
