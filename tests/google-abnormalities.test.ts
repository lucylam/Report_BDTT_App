import { describe, expect, it } from "vitest";
import {
  ABNORMALITY_SHEET_HEADERS,
  buildAbnormalitySheetValues,
  compareAbnormalitySheet
} from "@/lib/google/abnormalities";
import type { BdttAbnormality, Profile, Task } from "@/types/domain";

const profile: Profile = {
  id: "user-1", email: "vinh@example.com", username: "vinhlpp", employeeCode: "1",
  fullName: "Lâm Phùng Phước Vinh", resourceName: "LÂM PHÙNG PHƯỚC VINH",
  nhom: "Hậu cần & Tổng hợp", nhomTruong: "", role: "admin", orgGroup: "Hậu cần & Tổng hợp",
  subgroup: "", orgRole: "member", orgTitle: "Thành viên", orgAssignment: "",
  managedGroups: [], managedSubgroups: [], isPlaceholder: false, canLogin: true,
  mustChangePassword: false
};

const task: Task = {
  id: "task-1", stt: 1, taskName: "Kiểm tra van", wo: "WO-01", tagname: "04HV-1001",
  nhom: "TB Chấp hành", donVi: "AMONIA", section: "4100", duration: "1 hr", priority: 1,
  startDate: "2026-09-26", finishDate: "2026-09-26", resourceName: "HỮU VĂN CƯNG",
  nhomTruong: "LÝ NGỌC LĨNH", assignedTo: "user-1", reporterId: "user-1",
  isCancelled: false, cancelReason: ""
};

const abnormality: BdttAbnormality = {
  id: "abnormal-1", taskId: task.id, title: "Rò khí", description: "Rò tại đầu nối",
  location: "4100", severity: "high", status: "resolved", reportedBy: profile.id,
  assignedTo: profile.id, resolutionNote: "Đã siết lại đầu nối", photoPaths: [],
  createdAt: "2026-09-26T06:30:00.000Z", updatedAt: "2026-09-26T07:45:00.000Z",
  resolvedAt: "2026-09-26T07:40:00.000Z"
};

describe("Google Sheet abnormalities snapshot", () => {
  it("exports reporter and report time with task and workflow data", () => {
    const values = buildAbnormalitySheetValues([abnormality], [task], [profile]);

    expect(values[0]).toEqual([...ABNORMALITY_SHEET_HEADERS]);
    expect(values[1]).toEqual([
      "abnormal-1", "04HV-1001", "WO-01", "Kiểm tra van", "Rò khí", "Rò tại đầu nối",
      "4100", "Cao", "Đã khắc phục", "Lâm Phùng Phước Vinh", "26/09/2026 13:30:00",
      "Lâm Phùng Phước Vinh", "Đã siết lại đầu nối", "26/09/2026 14:40:00", "",
      "26/09/2026 14:45:00"
    ]);
  });

  it("previews added, changed and removed abnormalities", () => {
    const current = buildAbnormalitySheetValues([abnormality], [task], [profile]);
    const changed = [...current[1]];
    changed[4] = "Tiêu đề cũ";
    const removed = [...current[1]];
    removed[0] = "abnormal-removed";

    expect(compareAbnormalitySheet(current, [current[0], changed, removed])).toEqual({
      total: 1,
      added: 0,
      changed: 1,
      removed: 1
    });
  });
});
