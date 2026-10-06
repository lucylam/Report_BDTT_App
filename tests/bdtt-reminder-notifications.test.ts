import { describe, expect, it } from "vitest";
import {
  createBdttReminderNotificationId,
  formatMissingReporterGroupSummary,
  getBdttReportActionWindow,
  getBdttReminderPhase,
  getMissingBdttReporters,
  isBdttReminderDateEligible,
  isBdttReminderNotificationVisible,
  resolveBdttReporterOrgGroup
} from "@/lib/api/bdttReminderNotifications";

describe("BDTT reminder notifications", () => {
  it("uses the 13:30 and 14:00 Vietnam time boundaries", () => {
    expect(getBdttReminderPhase(new Date("2026-09-15T06:29:59.000Z"))).toBe("none");
    expect(getBdttReminderPhase(new Date("2026-09-15T06:30:00.000Z"))).toBe("reporter");
    expect(getBdttReminderPhase(new Date("2026-09-15T06:59:59.000Z"))).toBe("reporter");
    expect(getBdttReminderPhase(new Date("2026-09-15T07:00:00.000Z"))).toBe("summary");
  });

  it("creates a stable unique notification id for each daily recipient context", () => {
    const first = createBdttReminderNotificationId("bdtt:live:2026-09-15:user-a");
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(createBdttReminderNotificationId("bdtt:live:2026-09-15:user-a")).toBe(first);
    expect(createBdttReminderNotificationId("bdtt:live:2026-09-15:user-b")).not.toBe(first);
  });

  it("counts report actions by the Vietnam calendar day, independent of report_date", () => {
    expect(getBdttReportActionWindow("2026-09-15")).toEqual({
      start: "2026-09-14T17:00:00.000Z",
      end: "2026-09-15T17:00:00.000Z"
    });
  });

  it("only enables missing-report reminders from the first task start date", () => {
    expect(isBdttReminderDateEligible("2026-09-19", "2026-09-20")).toBe(false);
    expect(isBdttReminderDateEligible("2026-09-20", "2026-09-20")).toBe(true);
    expect(isBdttReminderDateEligible("2026-09-21", "2026-09-20")).toBe(true);
    expect(isBdttReminderDateEligible("2026-09-20", null)).toBe(false);
  });

  it("hides old BDTT reminders but keeps unrelated notifications", () => {
    const oldReminder = {
      eventType: "bdtt_admin_missing_report_summary",
      createdAt: "2026-09-13T07:21:34.000Z",
      firstTaskStartDate: "2026-09-20"
    };
    expect(isBdttReminderNotificationVisible(oldReminder)).toBe(false);
    expect(isBdttReminderNotificationVisible({
      ...oldReminder,
      createdAt: "2026-09-20T07:00:00.000Z"
    })).toBe(true);
    expect(isBdttReminderNotificationVisible({
      ...oldReminder,
      eventType: "am_task_assigned"
    })).toBe(true);
  });

  it("lists only missing reporting-role profiles inside the requested group", () => {
    const profiles = [
      { id: "a", fullName: "An", orgGroup: "Nhóm 1" },
      { id: "b", fullName: "Bình", orgGroup: "Nhóm 1" },
      { id: "c", fullName: "Cường", orgGroup: "Nhóm 2" }
    ];
    expect(
      getMissingBdttReporters({
        profiles,
        reportingRoleIds: new Set(["a", "b", "c"]),
        submittedReporterIds: new Set(["a"]),
        orgGroup: "Nhóm 1"
      }).map((profile) => profile.id)
    ).toEqual(["b"]);
  });

  it("uses campaign group metadata and never falls back to the 2026 organization seed", () => {
    expect(resolveBdttReporterOrgGroup({ username: "thanhcm", orgGroup: "TB Đo lường" })).toBe(
      "TB Đo lường"
    );
    expect(resolveBdttReporterOrgGroup({ username: "thanhcm", orgGroup: null })).toBe(
      "Chưa phân nhóm"
    );
    expect(resolveBdttReporterOrgGroup({ username: "unknown", orgGroup: null })).toBe(
      "Chưa phân nhóm"
    );
  });

  it("summarizes missing reporters by group instead of joining every name", () => {
    expect(
      formatMissingReporterGroupSummary([
        { orgGroup: "TB Đo lường" },
        { orgGroup: "TB Chấp hành" },
        { orgGroup: "TB Đo lường" }
      ])
    ).toEqual(["• TB Chấp hành: 1 người", "• TB Đo lường: 2 người"]);
  });
});
