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
      description="Mỗi việc nhập một lần, tại người làm; mọi báo cáo là góc nhìn của cùng dữ liệu."
      eyebrow="Cổng quản lý Xưởng Điều khiển"
      state={state}
      title="Tổng quan"
    >
      {(me, modules) => (
        <>
          <Widget>
            <WidgetHeader icon="account" subtitle={`${me.actor.employeeId} · ${me.actor.title}`} title={me.actor.fullName} />
            <dl className="grid gap-3 px-4 pb-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs font-semibold uppercase text-[var(--text-soft)]">Đơn vị</dt>
                <dd className="mt-1 font-semibold text-[var(--foreground)]">{me.actor.unitName ?? "Chưa phân công"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase text-[var(--text-soft)]">Vai trò</dt>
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
              <div>
                <dt className="text-xs font-semibold uppercase text-[var(--text-soft)]">Phạm vi</dt>
                <dd className="mt-1 font-semibold text-[var(--foreground)]">{me.scopeLabel.replace("Phạm vi: ", "")}</dd>
              </div>
            </dl>
          </Widget>

          <Widget>
            <WidgetHeader icon="workorder" subtitle="Module của Cổng Xưởng, theo quyền đã cấp" title="Công tác được cấp" />
            {modules.length === 0 ? (
              <SectionSkeleton className="px-4 pb-4" label="Đang tải công tác…" rows={2} trackProgress={false} variant="chips" />
            ) : (
              <ul className="grid gap-2 px-4 pb-4 sm:grid-cols-2">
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

          <Widget>
            <WidgetHeader icon="check" subtitle="Điền kế hoạch, duyệt, gửi báo cáo sẽ hiện ở đây" title="Việc cần làm" />
            <p className="px-4 pb-4 text-sm text-[var(--text-muted)]">
              Chưa có việc nào. Kế hoạch nghỉ phép tháng (giai đoạn 1) sẽ là việc đầu tiên xuất hiện ở đây.
            </p>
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
