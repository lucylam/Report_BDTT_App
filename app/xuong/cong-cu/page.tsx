"use client";

import Link from "next/link";
import { Badge, Button, Icon } from "@/components/ui";
import { XuongModuleIcon } from "@/components/xuong/XuongModuleIcon";
import { XuongShell } from "@/components/xuong/XuongShell";
import { clearTestSessionKeys, useTestRuntimeAvailable } from "@/components/xuong/XuongTestBar";
import { formatXuongUnitLabel, getXuongNavigation, type XuongNavItem } from "@/lib/xuong/navigation";

const initialsOf = (fullName: string): string => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
  return fullName.slice(0, 2).toUpperCase() || "NV";
};

const logout = async (): Promise<void> => {
  clearTestSessionKeys();
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  window.location.assign("/");
};

const ToolTile = ({ item }: { readonly item: XuongNavItem }): React.ReactElement => {
  const isDisabled = Boolean(item.disabled || !item.href);
  const body = (
    <>
      <XuongModuleIcon disabled={isDisabled} moduleKey={item.key} size="md" />
      <span
        className={`text-[0.8125rem] font-semibold leading-snug ${
          isDisabled ? "text-[var(--text-muted)]" : "text-[var(--foreground)]"
        }`}
      >
        {item.shortLabel}
      </span>
      {item.disabled ? (
        <span className="rounded-full border border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--text-soft)]">
          Sắp mở
        </span>
      ) : null}
    </>
  );

  if (isDisabled || !item.href) {
    return (
      <div
        aria-disabled="true"
        className="flex cursor-not-allowed select-none flex-col items-center gap-1.5 py-1 text-center"
        title="Tính năng đang hoàn thiện"
      >
        {body}
      </div>
    );
  }

  return (
    <Link
      className="v10-module-tile focus-ring pressable flex flex-col items-center gap-1.5 rounded-2xl py-1 text-center no-underline transition-colors hover:bg-[var(--v10-card)]/60"
      href={item.href}
    >
      {body}
    </Link>
  );
};

const XuongToolsPage = (): React.ReactElement => {
  const testModeAvailable = useTestRuntimeAvailable();

  return (
    <XuongShell description="Chọn nhanh phân hệ, công cụ tác nghiệp và cài đặt tài khoản." title="Công cụ Xưởng">
      {(me, modules) => {
        const { actor } = me;
        const groups = getXuongNavigation(
          {
            ...actor,
            profileId: "",
            workMode: "office",
            roles: actor.roles.map((role) => ({ ...role, validFrom: "0000-01-01" }))
          },
          modules
        );

        const allTools = groups
          .flatMap((group) => group.items)
          .filter((item) => item.key !== "home" && item.key !== "mywork" && (Boolean(item.href) || Boolean(item.disabled)));
        const orderedTools = [
          ...allTools.filter((item) => !item.disabled),
          ...allTools.filter((item) => item.disabled)
        ];

        return (
          <div className="flex flex-col gap-5">
            <section>
              <h2 className="mb-3 px-0.5 text-[0.7812rem] font-bold uppercase tracking-[0.04em] text-[var(--text-soft)]">
                Phân hệ &amp; Công cụ
              </h2>
              <div className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-5">
                {orderedTools.map((item) => (
                  <ToolTile item={item} key={item.key} />
                ))}
              </div>
            </section>

            <section>
              <h2 className="mb-2.5 px-0.5 text-[0.7812rem] font-bold uppercase tracking-[0.04em] text-[var(--text-soft)]">
                Tài khoản &amp; Tiện ích
              </h2>
              <div className="v10-card flex flex-col gap-3.5 p-4">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--v10-emerald-soft)] text-sm font-bold text-[var(--v10-emerald-strong)]">
                    {initialsOf(actor.fullName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.9688rem] font-bold text-[var(--foreground)]">{actor.fullName}</p>
                    <p className="text-[0.8438rem] text-[var(--text-muted)]">
                      {actor.employeeId} · {actor.title}
                    </p>
                    <p className="text-[0.8125rem] font-medium text-[var(--v10-emerald-strong)]">
                      {formatXuongUnitLabel(actor.unitId, actor.unitName)}
                    </p>
                  </div>
                </div>

                {actor.roles.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {actor.roles.map((r) => (
                      <Badge key={`${r.role}-${r.scopeUnitId ?? "all"}`} tone="primary">
                        {r.label}
                      </Badge>
                    ))}
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2 border-t border-[var(--v10-card-outer-ring)] pt-3">
                  {testModeAvailable ? (
                    <Link
                      className="v10-subcard focus-ring inline-flex min-h-10 items-center gap-2 border-dashed px-3 text-[0.875rem] font-semibold text-amber-700 no-underline dark:text-amber-300"
                      href="/xuong/test"
                    >
                      <Icon className="h-4 w-4 shrink-0" name="demo" strokeWidth={1.85} />
                      <span>Chế độ Test</span>
                    </Link>
                  ) : null}
                  <Link
                    className="v10-subcard focus-ring inline-flex min-h-10 items-center gap-2 px-3 text-[0.875rem] font-semibold text-[var(--foreground)] no-underline"
                    href="/xuong/cai-dat"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-[var(--v10-emerald)]" name="settings" strokeWidth={1.85} />
                    <span>Cài đặt giao diện</span>
                  </Link>
                  <Link
                    className="v10-subcard focus-ring inline-flex min-h-10 items-center gap-2 px-3 text-[0.875rem] font-semibold text-[var(--foreground)] no-underline"
                    href="/change-password"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-[var(--v10-emerald)]" name="shield" strokeWidth={1.85} />
                    <span>Đổi mật khẩu</span>
                  </Link>
                  <Button className="ml-auto" onClick={() => void logout()} size="sm" variant="secondary">
                    <Icon name="logout" /> Đăng xuất
                  </Button>
                </div>
              </div>
            </section>
          </div>
        );
      }}
    </XuongShell>
  );
};

export default XuongToolsPage;
