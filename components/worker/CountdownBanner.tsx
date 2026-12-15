"use client";

import { useEffect, useState } from "react";
import {
  formatViDate,
  getOperationalReportDate,
  minutesUntilReportCutoff
} from "@/lib/date";

export const CountdownBanner = (): React.ReactElement => {
  const [minutesLeft, setMinutesLeft] = useState<number>(minutesUntilReportCutoff());

  useEffect(() => {
    const interval = window.setInterval(() => {
      setMinutesLeft(minutesUntilReportCutoff());
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  if (minutesLeft === 0) {
    const nextReportDate = formatViDate(getOperationalReportDate());

    return (
      <div className="mt-2 rounded-2xl border border-amber-500/30 bg-[var(--surface-warm)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--accent-strong)] backdrop-blur-md">
        Quá hạn báo cáo 14:00. Dữ liệu cập nhật từ lúc này sẽ được tính cho ngày {nextReportDate}.
      </div>
    );
  }

  const hours = Math.floor(minutesLeft / 60);
  const minutes = minutesLeft % 60;
  const urgentClass =
    minutesLeft <= 30
      ? "bg-[var(--danger-soft)] text-[var(--danger-strong)]"
      : minutesLeft <= 90
        ? "bg-[var(--surface-warm)] text-[var(--accent-strong)]"
        : "bg-[var(--success-soft)] text-[var(--success-strong)]";

  return (
    <div className={`mt-2 rounded-2xl border border-[var(--v10-card-outer-ring)] px-3.5 py-2.5 text-[13px] backdrop-blur-md ${urgentClass}`}>
      Mốc 14:00 · còn <span className="font-semibold">{hours} giờ {minutes} phút</span>.
    </div>
  );
};
