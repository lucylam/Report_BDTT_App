import { describe, expect, it } from "vitest";
import { pickRoleHolders } from "@/lib/xuong/notify";
import { leavePendingNotice } from "@/lib/xuong/leave/notify";
import { weeklyNotice } from "@/lib/xuong/weekly/notify";

const T = "2026-12-16";

describe("Thông báo chuông theo quy trình", () => {
  it("chọn đúng người đang giữ vai trò, theo đơn vị và hạn hiệu lực", () => {
    const rows = [
      { employee_id: "qd", role: "manager" as const, scope_unit_id: null, valid_from: "2026-01-01", valid_to: null },
      { employee_id: "pqd", role: "deputy_manager" as const, scope_unit_id: null, valid_from: "2026-01-01", valid_to: null },
      { employee_id: "dt1", role: "unit_head" as const, scope_unit_id: "tbch", valid_from: "2026-01-01", valid_to: null },
      { employee_id: "dt2", role: "unit_head" as const, scope_unit_id: "tbdl", valid_from: "2026-01-01", valid_to: null },
      { employee_id: "cu", role: "manager" as const, scope_unit_id: null, valid_from: "2025-01-01", valid_to: "2026-06-30" }
    ];
    expect(pickRoleHolders(rows, [{ role: "manager" }, { role: "deputy_manager" }], T)).toEqual(["qd", "pqd"]);
    expect(pickRoleHolders(rows, [{ role: "unit_head", scopeUnitId: "tbch" }], T)).toEqual(["dt1"]);
  });

  it("báo cáo tuần: gửi, gửi lại kèm nội dung cập nhật, QĐ đã xem", () => {
    const base = { unitId: "tbch", teamName: "Đội TB Chấp hành", week: "2026-W51", actorName: "Lý Ngọc Lĩnh" };
    const sent = weeklyNotice({ ...base, kind: "submitted" });
    expect(sent.eventType).toBe("weekly_report_submitted");
    expect(sent.title).toMatch(/đã gửi/);
    expect(sent.href).toBe("/xuong/bao-cao-tuan?donVi=tbch&tuan=2026-W51");
    const again = weeklyNotice({ ...base, kind: "resubmitted", note: "Sửa số BDĐK" });
    expect(again.title).toMatch(/đã cập nhật/);
    expect(again.message).toMatch(/Sửa số BDĐK/);
    const seen = weeklyNotice({ ...base, kind: "seen", actorName: "Quách Kía" });
    expect(seen.title).toMatch(/Quản đốc đã xem/);
    expect(seen.message).toMatch(/Quách Kía/);
  });

  it("kế hoạch làm việc: Đội trưởng duyệt cấp 1 → QĐ nhận chuông chờ duyệt", () => {
    const n = leavePendingNotice({ unitId: "tbdl", unitName: "Đội TB Đo lường", month: "2027-01", actorName: "Nguyễn Thanh Hải" });
    expect(n.title).toMatch(/chờ Quản đốc duyệt/);
    expect(n.message).toMatch(/Đội trưởng/);
    expect(n.href).toBe("/xuong/nghi-phep?thang=2027-01&donVi=tbdl");
  });
});
