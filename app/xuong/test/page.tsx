"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Badge, Button, Widget, WidgetHeader } from "@/components/ui";
import { XuongShell } from "@/components/xuong/XuongShell";
import {
  exitTestMode,
  getActiveTestPersonaId,
  isTestFeatureEnabled,
  isTestModeActive,
  switchTestPersona
} from "@/components/xuong/XuongTestBar";
import { TEST_PERSONAS } from "@/lib/xuong/testPersonas";
import { resetTestDb } from "@/lib/xuong/testStore";

const XuongTestPage = (): React.ReactElement => {
  const enabled = isTestFeatureEnabled();
  const [active, setActive] = useState(false);
  const [personaId, setPersonaId] = useState("dt_tbdl");

  useEffect(() => {
    if (!enabled) return;
    const id = window.setTimeout(() => {
      setActive(isTestModeActive());
      setPersonaId(getActiveTestPersonaId());
    }, 0);
    return () => window.clearTimeout(id);
  }, [enabled]);

  if (!enabled) {
    return (
      <XuongShell
        description="Chế độ Test (đóng vai) bị tắt mặc định trên môi trường vận hành để bảo vệ dữ liệu và kết nối thật."
        eyebrow="Hộp cát kiểm thử"
        title="Chế độ Test không khả dụng"
      >
        {() => (
          <Alert tone="info">
            Chế độ Test đã được khóa trên môi trường Production.{" "}
            <Link className="font-semibold underline" href="/xuong">
              Quay lại Cổng Xưởng
            </Link>
            .
          </Alert>
        )}
      </XuongShell>
    );
  }

  return (
    <XuongShell
      description="Đóng vai toàn bộ chức danh của Xưởng (Quản đốc, Phó QĐ, Tổng hợp, Đội trưởng, Tổ trưởng, KTV) để test luồng thực tế. Mọi dữ liệu nhập chỉ lưu trong localStorage trình duyệt, không đụng Supabase."
      eyebrow="Hộp cát kiểm thử"
      title="Chế độ Test (đóng vai)"
    >
      {() => (
        <>
          <Alert tone={active ? "warning" : "info"}>
            {active
              ? "Chế độ Test ĐANG BẬT. Bạn có thể đổi vai ngay trên thanh màu vàng phía trên hoặc chọn thẻ bên dưới; toàn bộ dữ liệu Báo cáo tuần được lưu cục bộ (localStorage)."
              : "Chế độ Test ĐANG TẮT (bạn đang dùng dữ liệu thật từ Supabase). Bấm vào bất kỳ vai trò nào bên dưới để bật Chế độ Test ngay."}
          </Alert>

          <Widget variant="flat">
            <WidgetHeader
              action={
                <div className="flex flex-wrap gap-2">
                  {active ? (
                    <>
                      <Button
                        onClick={() => {
                          resetTestDb();
                          window.location.reload();
                        }}
                        size="sm"
                        variant="secondary"
                      >
                        Đặt lại dữ liệu mẫu
                      </Button>
                      <Button onClick={exitTestMode} size="sm" variant="danger">
                        Thoát Test (về dữ liệu thật)
                      </Button>
                    </>
                  ) : (
                    <Button onClick={() => switchTestPersona("dt_tbdl")} size="sm">
                      Bật Chế độ Test
                    </Button>
                  )}
                </div>
              }
              subtitle="Bấm vào một vai trò để đăng nhập giả lập ngay (không cần mật khẩu)"
              title="Chọn vai trò muốn thử"
              variant="flat"
            />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {TEST_PERSONAS.map((p) => {
                const selected = active && p.id === personaId;
                return (
                  <button
                    className={`flex flex-col items-start gap-1.5 rounded-xl border p-3.5 text-left transition-colors ${
                      selected
                        ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                        : "border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]"
                    }`}
                    key={p.id}
                    onClick={() => switchTestPersona(p.id)}
                    type="button"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[var(--foreground)]">{p.label}</span>
                      {selected ? <Badge tone="primary">Đang chọn</Badge> : null}
                    </div>
                    <span className="text-xs font-semibold text-[var(--text-muted)]">
                      {p.actor.fullName} · {p.actor.employeeId}
                    </span>
                    <span className="text-xs leading-relaxed text-[var(--text-muted)]">{p.summary}</span>
                  </button>
                );
              })}
            </div>
          </Widget>

          <Widget variant="flat">
            <WidgetHeader
              subtitle="Kịch bản kiểm thử nhanh 4 bước xuyên vai trên Báo cáo tuần"
              title="Mở nhanh màn hình để test"
              variant="flat"
            />
            <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-[var(--text-muted)]">
              <li>
                Chọn <b>Tổ trưởng TBĐL</b> → mở <b>Báo cáo tuần</b> → tab <b>Nhập tuần</b> → sửa số BDĐK, thêm/dán SCĐX (thấy <b>không có</b> nút Gửi Quản đốc).
              </li>
              <li>
                Đổi sang <b>Đội trưởng TBĐL</b> → thấy dữ liệu Tổ trưởng vừa nhập → bấm <b>Gửi Quản đốc</b> (báo cáo khóa snapshot).
              </li>
              <li>
                Đổi sang <b>Người tổng hợp</b> → mở tab <b>Tổng quan Xưởng</b> → thấy cả 3 đội tự cộng → sửa câu chữ &amp; bấm <b>Chuyển Quản đốc</b>.
              </li>
              <li>
                Đổi sang <b>Quản đốc</b> → bấm <b>Đã nhận</b> / <b>Trả lại</b> báo cáo đội, và <b>Duyệt &amp; chốt Xưởng</b> → thử <b>Xuất Excel</b>.
              </li>
            </ol>
            <div className="flex flex-wrap gap-2">
              <Link
                className="inline-flex min-h-11 items-center rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-contrast)] no-underline hover:opacity-90"
                href="/xuong/bao-cao-tuan"
              >
                Mở Báo cáo tuần
              </Link>
              <Link
                className="inline-flex min-h-11 items-center rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--foreground)] no-underline hover:bg-[var(--surface-muted)]"
                href="/xuong/nhan-su"
              >
                Mở Danh sách nhân sự
              </Link>
              <Link
                className="inline-flex min-h-11 items-center rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--foreground)] no-underline hover:bg-[var(--surface-muted)]"
                href="/xuong/nghi-phep"
              >
                Mở Kế hoạch nghỉ phép
              </Link>
            </div>
          </Widget>
        </>
      )}
    </XuongShell>
  );
};

export default XuongTestPage;
