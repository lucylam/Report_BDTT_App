"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Badge, Button, Widget, WidgetHeader } from "@/components/ui";
import { XuongShell } from "@/components/xuong/XuongShell";
import {
  canUseTestRuntime,
  exitTestMode,
  getActiveTestPersonaId,
  isTestAccountSession,
  isTestModeActive,
  switchTestPersona,
  useTestRuntimeAvailable
} from "@/components/xuong/XuongTestBar";
import { formatTestPersonaOption, TEST_PERSONA_GROUPS, TEST_PERSONAS } from "@/lib/xuong/testPersonas";
import { resetTestDb } from "@/lib/xuong/testStore";

const XuongTestPage = (): React.ReactElement => {
  const enabled = useTestRuntimeAvailable();
  const [active, setActive] = useState(false);
  const [personaId, setPersonaId] = useState("dt_tbdl");
  const [testAccount, setTestAccount] = useState(false);

  useEffect(() => {
    if (!canUseTestRuntime()) return;
    const id = window.setTimeout(() => {
      setActive(isTestModeActive());
      setPersonaId(getActiveTestPersonaId());
      setTestAccount(isTestAccountSession());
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
                        {testAccount ? "Đăng xuất Test (về đăng nhập)" : "Thoát Test (về dữ liệu thật)"}
                      </Button>
                    </>
                  ) : (
                    <Button onClick={() => switchTestPersona("dt_tbdl")} size="sm">
                      Bật Chế độ Test
                    </Button>
                  )}
                </div>
              }
              subtitle="Chọn nhanh vai trò tiêu biểu hoặc chọn bất kỳ ai trong toàn bộ 55 CBCNV"
              title="Chọn vai trò muốn thử"
              variant="flat"
            />
            <div className="mb-4 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
              <label className="text-[0.8125rem] font-semibold text-[var(--foreground)]" htmlFor="test-page-all-select">
                Đóng vai toàn bộ CBCNV (55 người):
              </label>
              <select
                aria-label="Chọn bất kỳ CBCNV nào trong 55 người để đóng vai"
                className="focus-ring min-h-10 flex-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-[0.8438rem] font-medium text-[var(--foreground)] sm:max-w-md"
                id="test-page-all-select"
                onChange={(e) => switchTestPersona(e.target.value)}
                value={personaId}
              >
                {TEST_PERSONA_GROUPS.map((group) => (
                  <optgroup key={group.unitId} label={group.unitLabel}>
                    {group.personas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {formatTestPersonaOption(p)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {TEST_PERSONAS.map((p) => {
                const selected = active && p.id === personaId;
                return (
                  <button
                    className={`v10-subcard v10-subcard-interactive focus-ring flex flex-col items-start gap-1.5 p-3.5 text-left ${
                      selected
                        ? "!border-[var(--v10-emerald)] !bg-[var(--v10-emerald-soft)] ring-1 ring-[var(--v10-emerald)]/30"
                        : ""
                    }`}
                    key={p.id}
                    onClick={() => switchTestPersona(p.id)}
                    type="button"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-[0.8438rem] font-semibold text-[var(--foreground)]">{p.label}</span>
                      {selected ? <Badge tone="primary">Đang chọn</Badge> : null}
                    </div>
                    <span className="text-[0.75rem] font-semibold text-[var(--text-muted)]">
                      {p.actor.fullName} · {p.actor.employeeId}
                    </span>
                    <span className="text-[0.75rem] leading-relaxed text-[var(--text-muted)]">{p.summary}</span>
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
                className="v10-cta-pill focus-ring !min-h-10 !px-4"
                href="/xuong/bao-cao-tuan"
              >
                Mở Báo cáo tuần
              </Link>
              <Link
                className="v10-subcard v10-subcard-interactive focus-ring inline-flex min-h-10 items-center px-4 text-[0.8438rem] font-semibold text-[var(--foreground)] no-underline"
                href="/xuong/nhan-su"
              >
                Mở Danh sách nhân sự
              </Link>
              <Link
                className="v10-subcard v10-subcard-interactive focus-ring inline-flex min-h-10 items-center px-4 text-[0.8438rem] font-semibold text-[var(--foreground)] no-underline"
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
