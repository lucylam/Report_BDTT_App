"use client";

import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Badge, Button, Icon } from "@/components/ui";
import { XuongShell } from "@/components/xuong/XuongShell";
import { isTestFeatureEnabled } from "@/components/xuong/XuongTestBar";
import { getXuongNavigation, type XuongNavItem } from "@/lib/xuong/navigation";

const ICON_TONE: Readonly<Record<string, string>> = {
  weekly: "bg-emerald-500/14 text-emerald-700 dark:text-emerald-300",
  leave: "bg-sky-500/14 text-sky-700 dark:text-sky-300",
  people: "bg-amber-500/14 text-amber-700 dark:text-amber-300",
  access: "bg-violet-500/14 text-violet-700 dark:text-violet-300",
  audit: "bg-slate-500/14 text-slate-700 dark:text-slate-300",
  "module-bdtt": "bg-teal-500/12 text-teal-700 dark:text-teal-300",
  "module-am": "bg-cyan-500/12 text-cyan-700 dark:text-cyan-300"
};

const initialsOf = (fullName: string): string => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
  return fullName.slice(0, 2).toUpperCase() || "NV";
};

const logout = async (): Promise<void> => {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  window.location.assign("/");
};

const ToolTile = ({ item }: { readonly item: XuongNavItem }): React.ReactElement => {
  const tone = ICON_TONE[item.key] ?? "bg-[var(--v10-emerald-soft)] text-[var(--v10-emerald-strong)]";
  const body = (
    <>
      <span className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl ${tone}`}>
        <Icon className="h-5 w-5" name={item.icon} strokeWidth={1.9} />
      </span>
      <span className="text-[12px] font-semibold leading-tight text-[var(--foreground)]">{item.shortLabel}</span>
      {item.disabled ? (
        <span className="rounded-full bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-soft)]">
          Sắp mở
        </span>
      ) : null}
    </>
  );

  if (item.disabled || !item.href) {
    return (
      <div
        aria-disabled="true"
        className="v10-card flex min-h-[104px] cursor-not-allowed select-none flex-col items-center justify-center gap-1.5 p-2.5 text-center opacity-45"
        title="Tính năng đang hoàn thiện"
      >
        {body}
      </div>
    );
  }

  return (
    <Link
      className="v10-card v10-card-interactive focus-ring pressable flex min-h-[104px] flex-col items-center justify-center gap-2 p-2.5 text-center no-underline"
      href={item.href}
    >
      {body}
    </Link>
  );
};

const XuongToolsPage = (): React.ReactElement => {
  const testModeAvailable = isTestFeatureEnabled();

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

        const sections = groups
          .map((group) => ({
            label: group.label,
            items: group.items.filter(
              (item) => item.key !== "home" && item.key !== "mywork" && (Boolean(item.href) || Boolean(item.disabled))
            )
          }))
          .filter((group) => group.items.length > 0);

        return (
          <div className="flex flex-col gap-5">
            {sections.map((section) => (
              <section key={section.label}>
                <h2 className="mb-2 px-0.5 text-[11.5px] font-bold uppercase tracking-[0.05em] text-[var(--text-soft)]">
                  {section.label}
                </h2>
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3">
                  {section.items.map((item) => (
                    <ToolTile item={item} key={item.key} />
                  ))}
                </div>
              </section>
            ))}

            <section>
              <h2 className="mb-2 px-0.5 text-[11.5px] font-bold uppercase tracking-[0.05em] text-[var(--text-soft)]">
                Tài khoản &amp; Tiện ích
              </h2>
              <div className="v10-card flex flex-col gap-3.5 p-4">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--v10-emerald-soft)] text-sm font-bold text-[var(--v10-emerald-strong)]">
                    {initialsOf(actor.fullName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-bold text-[var(--foreground)]">{actor.fullName}</p>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      {actor.employeeId} · {actor.unitName ?? actor.title}
                    </p>
                  </div>
                  <ThemeToggle />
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
                      className="v10-subcard focus-ring inline-flex min-h-10 items-center gap-2 border-dashed px-3 text-[13px] font-semibold text-amber-700 no-underline dark:text-amber-300"
                      href="/xuong/test"
                    >
                      <Icon className="h-4 w-4 shrink-0" name="demo" strokeWidth={1.85} />
                      <span>Chế độ Test</span>
                    </Link>
                  ) : null}
                  <Link
                    className="v10-subcard focus-ring inline-flex min-h-10 items-center gap-2 px-3 text-[13px] font-semibold text-[var(--foreground)] no-underline"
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
