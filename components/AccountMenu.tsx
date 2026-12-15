"use client";

import Link from "next/link";
import { useState } from "react";
import { DeveloperMark } from "@/components/DeveloperMark";
import { PwaInstallButton } from "@/components/PwaInstallButton";
import { Button, Dialog, Icon } from "@/components/ui";
import { cn } from "@/lib/ui";
import type { AuthAccount } from "@/types/domain";

interface AccountMenuProps {
  readonly account: AuthAccount;
  readonly compact?: boolean;
  readonly onLogout: () => void;
  readonly statusLabel?: string;
  readonly statusTone?: "success" | "warning";
  readonly showInstallButton?: boolean;
  readonly darkSurface?: boolean;
}

export const AccountMenu = ({
  account,
  compact = false,
  onLogout,
  statusLabel,
  statusTone = "success",
  showInstallButton = false,
  darkSurface = false
}: AccountMenuProps): React.ReactElement => {
  const [isOpen, setIsOpen] = useState<boolean>(false);

  return (
    <>
      <button
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label="Tài khoản"
        className={cn(
          "focus-ring pressable flex h-9 shrink-0 items-center rounded-full border text-left transition",
          darkSurface
            ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
            : "border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] text-[var(--foreground)] backdrop-blur-md hover:border-[var(--v10-card-hover-border)] hover:bg-[var(--v10-card-solid)]",
          compact
            ? "w-9 justify-center p-0"
            : "max-w-[14rem] gap-2 pl-1 pr-2.5"
        )}
        onClick={() => setIsOpen(true)}
        type="button"
      >
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#1b805c_0%,#14684a_100%)] text-[11.5px] font-bold text-white shadow-sm">
          {getInitials(account.fullName)}
        </span>
        {!compact ? (
          <>
            <span className="min-w-0">
              <span
                className={cn(
                  "block truncate text-[12.5px] font-semibold leading-tight",
                  darkSurface ? "text-white" : "text-[var(--foreground)]"
                )}
              >
                {account.fullName}
              </span>
              <span
                className={cn(
                  "block truncate text-[11px] font-normal leading-tight",
                  darkSurface ? "text-white/70" : "text-[var(--text-muted)]"
                )}
              >
                {account.orgTitle}
              </span>
            </span>
            <Icon
              className={cn("hidden h-3.5 w-3.5 sm:block", darkSurface ? "text-white/75" : "text-[var(--text-muted)]")}
              name="chevronDown"
            />
          </>
        ) : null}
      </button>

      {isOpen ? (
        <Dialog
          className="sm:max-w-md"
          description="Thông tin phiên làm việc, bảo mật và thao tác tài khoản."
          eyebrow="Tài khoản"
          onClose={() => setIsOpen(false)}
          title={account.fullName}
        >
          <div className="mt-5 space-y-4">
            <div className="v10-subcard p-4">
              <p className="text-[13.5px] font-semibold text-[var(--foreground)]">@{account.username}</p>
              <p className="mt-0.5 break-all text-[12.5px] text-[var(--text-muted)]">{account.email}</p>
              <div className="mt-3 rounded-xl border border-[var(--v10-card-outer-ring)] bg-[var(--primary-pale)] p-3">
                <p className="mobile-safe-text text-[13px] font-semibold text-[var(--primary-strong)]">
                  {account.orgTitle}
                </p>
                <p className="mobile-safe-text mt-1 text-[12.5px] leading-5 text-[var(--text-muted)]">
                  {account.orgAssignment}
                </p>
              </div>
              {statusLabel ? (
                <p
                  className={`mt-3 inline-flex min-h-8 items-center rounded-full px-3 text-xs font-semibold ${
                    statusTone === "success"
                      ? "bg-[var(--success-soft)] text-[var(--success)]"
                      : "bg-[var(--warning-soft)] text-[var(--warning-strong)]"
                  }`}
                >
                  {statusLabel}
                </p>
              ) : null}
            </div>

            {showInstallButton ? (
              <PwaInstallButton compact showHint variant="panel" />
            ) : null}

            <DeveloperMark compact />

            <div className="grid gap-2">
              <Link
                className="v10-cta-pill focus-ring w-full !min-h-10"
                href="/change-password"
              >
                <Icon name="shield" />
                Đổi mật khẩu
              </Link>
              <Button full onClick={onLogout} variant="secondary">
                <Icon name="logout" />
                Đăng xuất
              </Button>
              <Button full onClick={() => setIsOpen(false)} variant="ghost">
                Đóng
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </>
  );
};

const getInitials = (name: string): string => {
  const words = name.trim().split(/\s+/);
  const first = words[0]?.[0] ?? "B";
  const last = words[words.length - 1]?.[0] ?? "D";
  return `${first}${last}`.toUpperCase();
};
