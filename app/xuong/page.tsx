"use client";

import Link from "next/link";
import { Badge, Icon, Widget, WidgetHeader } from "@/components/ui";
import { XuongShell } from "@/components/xuong/XuongShell";
import { useXuongMe } from "@/hooks/useXuongMe";

const ROADMAP: readonly { readonly phase: string; readonly label: string; readonly note: string }[] = [
  { phase: "Giai đoạn 0", label: "Nền tảng", note: "Đăng nhập, đơn vị, nhân sự, vai trò, nhật ký" },
  { phase: "Giai đoạn 1", label: "Kế hoạch nghỉ phép", note: "Bảng tháng như Excel, duyệt 2 cấp, phụ lục tờ trình" },
  { phase: "Giai đoạn 1T", label: "Báo cáo tuần chuyển tiếp", note: "Đọc Google Sheet chung, dashboard đội và Xưởng" },
  { phase: "Giai đoạn 2", label: "Lõi Công việc", note: "Giao việc, Việc của tôi, báo cáo đội tự sinh" },
  { phase: "Giai đoạn 3–4", label: "Báo cáo Xưởng, KHMT", note: "Tự gộp 3 đội, % mục tiêu tự tính" }
];

const XuongHomePage = (): React.ReactElement => {
  const state = useXuongMe();

  return (
    <XuongShell
      description="Mỗi việc nhập một lần, tại người làm; mọi báo cáo là góc nhìn của cùng dữ liệu."
      eyebrow="Cổng quản lý Xưởng Điều khiển"
      state={state}
      title="Tổng quan"
    >
      {(me) => (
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
            <WidgetHeader icon="check" subtitle="Điền kế hoạch, duyệt, gửi báo cáo sẽ hiện ở đây" title="Việc cần làm" />
            <p className="px-4 pb-4 text-sm text-[var(--text-muted)]">
              Chưa có việc nào. Kế hoạch nghỉ phép tháng (giai đoạn 1) sẽ là việc đầu tiên xuất hiện ở đây.
            </p>
          </Widget>

          <Widget>
            <WidgetHeader icon="list" title="Lộ trình Cổng Xưởng" />
            <ol className="grid gap-2 px-4 pb-4">
              {ROADMAP.map((item, index) => (
                <li className="flex flex-wrap items-baseline gap-2 rounded-xl border border-[var(--line)] p-3" key={item.phase}>
                  <Badge tone={index === 0 ? "success" : "neutral"}>
                    {index === 0 ? <Icon className="mr-1" name="check" /> : null}
                    {item.phase}
                  </Badge>
                  <span className="font-semibold text-[var(--foreground)]">{item.label}</span>
                  <span className="text-sm text-[var(--text-muted)]">{item.note}</span>
                </li>
              ))}
            </ol>
          </Widget>

          <p className="text-sm text-[var(--text-muted)]">
            Cần dùng BDTT? <Link className="font-semibold text-[var(--primary-strong)]" href="/">Về cổng chung</Link>.
          </p>
        </>
      )}
    </XuongShell>
  );
};

export default XuongHomePage;
