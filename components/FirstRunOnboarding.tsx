"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Icon, type IconName } from "@/components/ui";

const STORAGE_KEY = "bdtt-onboarding-2026-complete";
const stepMeta: readonly { readonly icon: IconName; readonly className: string }[] = [
  { icon: "list", className: "bg-[var(--primary-soft)] text-[var(--primary-strong)]" },
  { icon: "wifiOff", className: "bg-[var(--info-soft)] text-[var(--info-strong)]" },
  { icon: "bell", className: "bg-[var(--danger-soft)] text-[var(--danger-strong)]" }
];

export const FirstRunOnboarding = (): React.ReactElement | null => {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (pathname.startsWith("/login") || pathname.startsWith("/change-password") || pathname.startsWith("/xuong")) return;
    if (window.localStorage.getItem(STORAGE_KEY) === "1") return;
    const timer = window.setTimeout(() => setOpen(true), 300);
    return () => window.clearTimeout(timer);
  }, [pathname]);
  // Cổng Xưởng (/xuong) có màn hình riêng, không hiện hướng dẫn BDTT.
  if (!open || pathname.startsWith("/xuong")) return null;
  const close = (): void => {
    window.localStorage.setItem(STORAGE_KEY, "1");
    setOpen(false);
  };
  return (
    <div aria-modal="true" className="fixed inset-0 z-[1200] flex items-end justify-center bg-[#091811]/45 p-3 backdrop-blur-md sm:items-center" role="dialog">
      <section className="v10-dialog w-full max-w-xl rounded-2xl p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div><p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--primary-strong)]">Hướng dẫn nhanh</p><h2 className="mt-1 text-[18px] font-semibold text-[var(--foreground)]">Bắt đầu làm việc với BDTT</h2></div>
          <button aria-label="Đóng hướng dẫn" className="icon-button focus-ring !h-9 !w-9 !min-h-9 !min-w-9 !rounded-full" onClick={close} type="button"><Icon className="h-4 w-4" name="close" /></button>
        </div>
        <ol className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            ["Việc hôm nay", "Mở Công việc, chọn task và nhập tiến độ."],
            ["Mất mạng", "Báo cáo được giữ trong hàng chờ và tự gửi lại."],
            ["Bất thường", "Tạo ghi nhận riêng, thêm ảnh và theo dõi xử lý."]
          ].map(([title, description], index) => (
            <li className="v10-subcard p-3.5" key={title}>
              <span className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${stepMeta[index].className}`}><Icon className="h-4 w-4" name={stepMeta[index].icon} /></span>
              <strong className="mt-2.5 block text-[13.5px] font-semibold text-[var(--foreground)]">{index + 1}. {title}</strong>
              <span className="mt-1 block text-[12.5px] leading-5 text-[var(--text-muted)]">{description}</span>
            </li>
          ))}
        </ol>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Link className="focus-ring inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] px-4 text-[13.5px] font-semibold text-[var(--foreground)] no-underline hover:border-[var(--v10-card-hover-border)]" href="/help" onClick={close}>Xem hướng dẫn đầy đủ</Link>
          <Button onClick={close}>Đã hiểu, bắt đầu</Button>
        </div>
      </section>
    </div>
  );
};
