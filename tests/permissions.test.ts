import { describe, expect, it } from "vitest";
import { getOrgScopeKey, ORG_GROUPS } from "@/lib/org2026";
import {
  canGenerateDemoProgress,
  canManageBdttTasks,
  canManagePersonnelOrg,
  canOpenBdttWorkOrders,
  canReportBdttTask,
  canUseTbchPn1ValveFilters,
  canViewPersonnelOrg,
  canViewProfile,
  canViewTask,
  getScopedAppData,
  hasFullOrgScope,
  isDataAdminAccount,
  isGlobalReadOnlyAccount,
  isReadOnlyBdttAccount
} from "@/lib/permissions";
import type {
  AppData,
  AuthAccount,
  OrgRole,
  Profile,
  ProgressRecord,
  Task,
  UserRole
} from "@/types/domain";

const makeAccount = (
  overrides: Partial<AuthAccount> & { readonly username: string }
): AuthAccount => ({
  id: `user-${overrides.username}`,
  email: `${overrides.username}@example.com`,
  employeeCode: "",
  fullName: overrides.username.toUpperCase(),
  resourceName: overrides.username.toUpperCase(),
  role: "worker" as UserRole,
  orgGroup: "Nhóm A",
  subgroup: "",
  orgRole: "member" as OrgRole,
  orgTitle: "",
  orgAssignment: "",
  managedGroups: [],
  managedSubgroups: [],
  isPlaceholder: false,
  canLogin: true,
  password: "x",
  mustChangePassword: false,
  ...overrides
});

const makeProfile = (
  overrides: Partial<Profile> & { readonly id: string }
): Profile => ({
  email: "",
  username: overrides.id,
  employeeCode: "",
  fullName: "",
  resourceName: "",
  nhom: "",
  nhomTruong: "",
  role: "worker" as UserRole,
  orgGroup: "Nhóm A",
  subgroup: "",
  orgRole: "member" as OrgRole,
  orgTitle: "",
  orgAssignment: "",
  managedGroups: [],
  managedSubgroups: [],
  isPlaceholder: false,
  canLogin: true,
  mustChangePassword: false,
  ...overrides
});

describe("hasFullOrgScope", () => {
  it("data admin và top manager có toàn quyền xem", () => {
    expect(hasFullOrgScope(makeAccount({ username: "vinhlpp" }))).toBe(true);
    expect(hasFullOrgScope(makeAccount({ username: "kiaq" }))).toBe(true);
    expect(hasFullOrgScope(makeAccount({ username: "VINHLPP " }))).toBe(true);
  });

  it("tổ trưởng và supervisor có toàn quyền xem", () => {
    expect(
      hasFullOrgScope(makeAccount({ username: "a", orgRole: "toTruong" }))
    ).toBe(true);
    expect(
      hasFullOrgScope(makeAccount({ username: "b", orgRole: "supervisor" }))
    ).toBe(true);
  });

  it("worker thường không có toàn quyền", () => {
    expect(hasFullOrgScope(makeAccount({ username: "worker1" }))).toBe(false);
    expect(hasFullOrgScope(null)).toBe(false);
  });
});

describe("isDataAdminAccount", () => {
  it("chỉ đúng với username vinhlpp (không phân biệt hoa thường)", () => {
    expect(isDataAdminAccount(makeAccount({ username: "vinhlpp" }))).toBe(true);
    expect(isDataAdminAccount(makeAccount({ username: "kiaq" }))).toBe(false);
    expect(isDataAdminAccount(null)).toBe(false);
  });
});

describe("canManageBdttTasks", () => {
  it("giữ toàn quyền quản trị task cho vinhlpp dù là thành viên Hậu cần", () => {
    expect(
      canManageBdttTasks(
        makeAccount({ username: "vinhlpp", role: "admin", orgRole: "member" })
      )
    ).toBe(true);
  });

  it("cho phép trưởng nhóm, phó nhóm và trưởng phân nhóm quản lý đúng phạm vi", () => {
    expect(
      canManageBdttTasks(
        makeAccount({ username: "lead-a", role: "admin", orgRole: "nhomTruong" })
      )
    ).toBe(true);
    expect(
      canManageBdttTasks(
        makeAccount({ username: "pnt-a", role: "admin", orgRole: "pnt" })
      )
    ).toBe(true);
    expect(
      canManageBdttTasks(
        makeAccount({ username: "deputy-a", role: "admin", orgRole: "nhomPho" })
      )
    ).toBe(true);
    expect(
      canManageBdttTasks(
        makeAccount({ username: "worker-a", role: "worker", orgRole: "member" })
      )
    ).toBe(false);
  });
});

describe("canGenerateDemoProgress", () => {
  it("cho phép DATA admin, tổ trưởng và giám sát có quyền admin", () => {
    expect(
      canGenerateDemoProgress(
        makeAccount({ username: "vinhlpp", role: "admin", orgRole: "member" })
      )
    ).toBe(true);
    expect(
      canGenerateDemoProgress(
        makeAccount({ username: "leader", role: "admin", orgRole: "toTruong" })
      )
    ).toBe(true);
    expect(
      canGenerateDemoProgress(
        makeAccount({ username: "supervisor", role: "admin", orgRole: "supervisor" })
      )
    ).toBe(true);
  });

  it("không cho worker hoặc admin phạm vi nhóm tạo dữ liệu chart toàn tổ", () => {
    expect(
      canGenerateDemoProgress(
        makeAccount({ username: "worker", role: "worker", orgRole: "supervisor" })
      )
    ).toBe(false);
    expect(
      canGenerateDemoProgress(
        makeAccount({ username: "lead", role: "admin", orgRole: "nhomTruong" })
      )
    ).toBe(false);
  });
});

describe("canManagePersonnelOrg", () => {
  it("chỉ cho phép vinhlpp và kiaq chỉnh cơ cấu nhân sự", () => {
    expect(canManagePersonnelOrg(makeAccount({ username: "vinhlpp" }))).toBe(true);
    expect(canManagePersonnelOrg(makeAccount({ username: "KIAQ " }))).toBe(true);
    expect(canManagePersonnelOrg(makeAccount({ username: "linhln" }))).toBe(false);
    expect(canManagePersonnelOrg(null)).toBe(false);
  });
});

describe("canViewProfile", () => {
  it("ai cũng xem được chính mình", () => {
    const account = makeAccount({ username: "worker1" });
    const ownProfile = makeProfile({ id: account.id });
    expect(canViewProfile(account, ownProfile)).toBe(true);
  });

  it("worker không xem được người khác", () => {
    const account = makeAccount({ username: "worker1" });
    const other = makeProfile({ id: "user-other" });
    expect(canViewProfile(account, other)).toBe(false);
  });

  it("admin xem được profile trong nhóm mình quản lý", () => {
    const admin = makeAccount({
      username: "nhomtruong1",
      role: "admin",
      managedGroups: ["Nhóm A"]
    });
    const inGroup = makeProfile({ id: "user-x", orgGroup: "Nhóm A" });
    const outGroup = makeProfile({ id: "user-y", orgGroup: "Nhóm B" });
    expect(canViewProfile(admin, inGroup)).toBe(true);
    expect(canViewProfile(admin, outGroup)).toBe(false);
  });

  it("nhóm trưởng xem được PNT/admin trong nhóm mình quản lý", () => {
    const groupLead = makeAccount({
      username: "lead-a",
      role: "admin",
      orgRole: "nhomTruong",
      managedGroups: ["Nhóm A"]
    });
    const pnt = makeProfile({
      id: "user-pnt-a",
      role: "admin",
      orgGroup: "Nhóm A",
      orgRole: "pnt",
      subgroup: "PN1"
    });
    const member = makeProfile({
      id: "user-member-a",
      role: "worker",
      orgGroup: "Nhóm A",
      orgRole: "member",
      subgroup: "PN1"
    });
    const outsidePnt = makeProfile({
      id: "user-pnt-b",
      role: "admin",
      orgGroup: "Nhóm B",
      orgRole: "pnt",
      subgroup: "PN1"
    });

    expect(canViewProfile(groupLead, pnt)).toBe(true);
    expect(canViewProfile(groupLead, member)).toBe(true);
    expect(canViewProfile(groupLead, outsidePnt)).toBe(false);
  });

  it("admin xem được profile trong subgroup mình quản lý", () => {
    const admin = makeAccount({
      username: "nhompho1",
      role: "admin",
      managedSubgroups: [getOrgScopeKey("Nhóm B", "PN1")]
    });
    const inSubgroup = makeProfile({
      id: "user-x",
      orgGroup: "Nhóm B",
      subgroup: "PN1"
    });
    const outSubgroup = makeProfile({
      id: "user-y",
      orgGroup: "Nhóm B",
      subgroup: "PN2"
    });
    expect(canViewProfile(admin, inSubgroup)).toBe(true);
    expect(canViewProfile(admin, outSubgroup)).toBe(false);
  });
});

describe("canViewTask", () => {
  const baseTask: Task = {
    id: "task-1",
    stt: 1,
    wo: "WO-1",
    tagname: "TAG-1",
    taskName: "Bảo dưỡng van",
    nhom: "Nhóm A",
    donVi: "Xưởng 1",
    section: "",
    duration: "1d",
    priority: 1,
    startDate: "",
    finishDate: "",
    resourceName: "WORKER1",
    nhomTruong: "",
    assignedTo: "user-x",
    isCancelled: false,
    cancelReason: ""
  };

  it("admin nhóm xem được task giao cho người trong nhóm", () => {
    const admin = makeAccount({
      username: "nhomtruong1",
      role: "admin",
      managedGroups: ["Nhóm A"]
    });
    const profiles = [makeProfile({ id: "user-x", orgGroup: "Nhóm A" })];
    expect(canViewTask(admin, baseTask, profiles)).toBe(true);
  });

  it("task chưa giao thì worker thường không xem được", () => {
    const account = makeAccount({ username: "worker1" });
    expect(
      canViewTask(account, { ...baseTask, assignedTo: "" }, [])
    ).toBe(false);
  });

  it("người được chỉ định báo cáo vẫn xem được task", () => {
    const reporter = makeAccount({ username: "reporter" });
    const profiles = [makeProfile({ id: reporter.id, orgGroup: "Nhóm A" })];
    expect(
      canViewTask(
        reporter,
        { ...baseTask, assignedTo: "user-other", reporterId: reporter.id },
        profiles
      )
    ).toBe(true);
  });

  it("người thực hiện vẫn xem được task khi người báo cáo là người khác", () => {
    const assignee = makeAccount({ username: "assignee" });
    expect(
      canViewTask(
        assignee,
        { ...baseTask, assignedTo: assignee.id, reporterId: "user-reporter" },
        []
      )
    ).toBe(true);
  });
});

describe("shared reporting scope for TB Chấp hành PN1", () => {
  const pnt = makeProfile({
    id: "user-cunghv",
    username: "cunghv",
    orgGroup: ORG_GROUPS.chapHanh,
    subgroup: "PN1",
    orgRole: "pnt"
  });
  const sharedTask: Task = {
    id: "task-tbch-pn1",
    stt: 1,
    wo: "WO-PN1",
    tagname: "TAG-PN1",
    taskName: "Hạng mục PN1",
    nhom: ORG_GROUPS.chapHanh,
    donVi: "",
    section: "PN1",
    duration: "1d",
    priority: 1,
    startDate: "",
    finishDate: "",
    resourceName: "HỮU VĂN CƯNG",
    nhomTruong: "LÝ NGỌC LĨNH",
    assignedTo: pnt.id,
    reporterId: pnt.id,
    isCancelled: false,
    cancelReason: ""
  };

  it("cho mọi thành viên PN1 xem và báo cáo task đứng tên PNT", () => {
    const member = makeAccount({
      username: "nhatpm",
      orgGroup: ORG_GROUPS.chapHanh,
      subgroup: "PN1"
    });

    expect(canReportBdttTask(member, sharedTask, [pnt])).toBe(true);
    expect(canViewTask(member, sharedTask, [pnt])).toBe(true);
    expect(canUseTbchPn1ValveFilters(member)).toBe(true);
  });

  it("cho vinhlpp quyền thành viên kiêm nhiệm PN1 nhưng không mở sang PN khác", () => {
    const vinh = makeAccount({
      username: "vinhlpp",
      role: "admin",
      orgGroup: ORG_GROUPS.hauCan,
      subgroup: ""
    });
    const pn2Lead = makeProfile({
      id: "user-hungtt",
      username: "hungtt",
      orgGroup: ORG_GROUPS.chapHanh,
      subgroup: "PN2"
    });

    expect(canReportBdttTask(vinh, sharedTask, [pnt])).toBe(true);
    expect(
      canReportBdttTask(
        vinh,
        { ...sharedTask, assignedTo: pn2Lead.id, reporterId: pn2Lead.id },
        [pn2Lead]
      )
    ).toBe(false);
    expect(canUseTbchPn1ValveFilters(vinh)).toBe(true);
  });

  it("không cấp quyền cho PN1 của nhóm khác", () => {
    const outsider = makeAccount({
      username: "chiendc",
      orgGroup: ORG_GROUPS.doLuong,
      subgroup: "PN1"
    });
    expect(canReportBdttTask(outsider, sharedTask, [pnt])).toBe(false);
    expect(canUseTbchPn1ValveFilters(outsider)).toBe(false);
  });

  it("không biến task Hậu cần đứng tên vinhlpp thành task dùng chung của PN1", () => {
    const member = makeAccount({
      username: "nhatpm",
      orgGroup: ORG_GROUPS.chapHanh,
      subgroup: "PN1"
    });
    const vinh = makeProfile({
      id: "user-vinhlpp",
      username: "vinhlpp",
      orgGroup: ORG_GROUPS.hauCan,
      subgroup: ""
    });

    expect(
      canReportBdttTask(
        member,
        { ...sharedTask, assignedTo: vinh.id, reporterId: vinh.id },
        [vinh]
      )
    ).toBe(false);
  });

  it("trả task PN1 và hồ sơ PNT cho thành viên trong dữ liệu đã scope", () => {
    const member = makeAccount({
      username: "nhatpm",
      orgGroup: ORG_GROUPS.chapHanh,
      subgroup: "PN1"
    });
    const memberProfile = makeProfile({
      id: member.id,
      username: member.username,
      orgGroup: member.orgGroup,
      subgroup: member.subgroup
    });
    const scoped = getScopedAppData(
      {
        accounts: [member],
        profiles: [memberProfile, pnt],
        tasks: [sharedTask],
        progress: [],
        dailySnapshots: [],
        offlineQueue: [],
        activeUserId: member.id
      },
      member
    );

    expect(scoped.tasks.map((task) => task.id)).toEqual([sharedTask.id]);
    expect(scoped.profiles.map((profile) => profile.id).sort()).toEqual(
      [member.id, pnt.id].sort()
    );
  });
});

describe("getScopedAppData", () => {
  const makeProgress = (taskId: string, userId: string): ProgressRecord => ({
    taskId,
    userId,
    reportDate: "2025-08-22",
    percent: 50,
    note: "",
    submittedAt: "2025-08-22T08:00:00+07:00"
  });

  const makeTaskForAssignee = (id: string, assignedTo: string, nhom = "Nhóm A"): Task => ({
    id,
    stt: 1,
    wo: `WO-${id}`,
    tagname: `TAG-${id}`,
    taskName: `Task ${id}`,
    nhom,
    donVi: "UTILITY",
    section: "",
    duration: "1d",
    priority: 1,
    startDate: "",
    finishDate: "",
    resourceName: assignedTo.toUpperCase(),
    nhomTruong: "",
    assignedTo,
    isCancelled: false,
    cancelReason: ""
  });

  it("scope nhóm trưởng giữ cả PNT, thành viên và task/progress của họ", () => {
    const groupLead = makeAccount({
      username: "lead-a",
      role: "admin",
      orgRole: "nhomTruong",
      managedGroups: ["Nhóm A"]
    });
    const pnt = makeProfile({
      id: "user-pnt-a",
      role: "admin",
      orgGroup: "Nhóm A",
      orgRole: "pnt",
      subgroup: "PN1"
    });
    const member = makeProfile({
      id: "user-member-a",
      role: "worker",
      orgGroup: "Nhóm A",
      orgRole: "member",
      subgroup: "PN1"
    });
    const outsidePnt = makeProfile({
      id: "user-pnt-b",
      role: "admin",
      orgGroup: "Nhóm B",
      orgRole: "pnt",
      subgroup: "PN1"
    });
    const pntTask = makeTaskForAssignee("task-pnt", pnt.id);
    const memberTask = makeTaskForAssignee("task-member", member.id);
    const outsideTask = makeTaskForAssignee("task-out", outsidePnt.id, "Nhóm B");
    const data: AppData = {
      accounts: [],
      profiles: [pnt, member, outsidePnt],
      tasks: [pntTask, memberTask, outsideTask],
      progress: [
        makeProgress(pntTask.id, pnt.id),
        makeProgress(memberTask.id, member.id),
        makeProgress(outsideTask.id, outsidePnt.id)
      ],
      dailySnapshots: [],
      offlineQueue: [],
      activeUserId: null
    };

    const scoped = getScopedAppData(data, groupLead);

    expect(scoped.profiles.map((profile) => profile.id).sort()).toEqual([
      member.id,
      pnt.id
    ]);
    expect(scoped.tasks.map((task) => task.id).sort()).toEqual([
      memberTask.id,
      pntTask.id
    ]);
    expect(scoped.progress.map((record) => record.userId).sort()).toEqual([
      member.id,
      pnt.id
    ]);
  });
});

describe("zone viewer accounts", () => {
  const zoneViewer = makeAccount({
    id: "user-zoneamo",
    username: "zoneamo",
    role: "worker",
    orgGroup: "Vận hành",
    subgroup: "AMONIA"
  });
  const responsible = makeProfile({ id: "user-responsible" });
  const amoniaTask: Task = {
    id: "task-amonia",
    stt: 1,
    wo: "WO-AMO",
    tagname: "TAG-AMO",
    taskName: "Task Amonia",
    nhom: "Nhóm A",
    donVi: "AMONIA",
    section: "1000",
    duration: "1d",
    priority: 1,
    startDate: "",
    finishDate: "",
    resourceName: "RESPONSIBLE",
    nhomTruong: "",
    assignedTo: responsible.id,
    reporterId: responsible.id,
    isCancelled: false,
    cancelReason: ""
  };
  const ureaTask = { ...amoniaTask, id: "task-urea", donVi: "UREA" };

  it("chỉ xem toàn bộ WO trong đúng zone và không được báo cáo", () => {
    expect(canViewTask(zoneViewer, amoniaTask, [responsible])).toBe(true);
    expect(canViewTask(zoneViewer, ureaTask, [responsible])).toBe(false);
    expect(
      canReportBdttTask(
        zoneViewer,
        { ...amoniaTask, assignedTo: zoneViewer.id, reporterId: zoneViewer.id },
        [responsible]
      )
    ).toBe(false);
  });

  it("lọc cả task, tiến độ và hồ sơ theo WO thuộc zone", () => {
    const scoped = getScopedAppData(
      {
        accounts: [zoneViewer],
        profiles: [
          makeProfile({ id: zoneViewer.id, username: zoneViewer.username }),
          responsible,
          makeProfile({ id: "user-outside" })
        ],
        tasks: [amoniaTask, ureaTask],
        progress: [
          {
            taskId: amoniaTask.id,
            userId: responsible.id,
            reportDate: "2026-09-11",
            percent: 50,
            note: ""
          },
          {
            taskId: ureaTask.id,
            userId: responsible.id,
            reportDate: "2026-09-11",
            percent: 75,
            note: ""
          }
        ],
        dailySnapshots: [],
        offlineQueue: [],
        activeUserId: zoneViewer.id
      },
      zoneViewer
    );

    expect(scoped.tasks.map((task) => task.id)).toEqual([amoniaTask.id]);
    expect(scoped.progress.map((record) => record.taskId)).toEqual([amoniaTask.id]);
    expect(scoped.profiles.map((profile) => profile.id).sort()).toEqual(
      [zoneViewer.id, responsible.id].sort()
    );
  });
});

describe("global guest account", () => {
  const guest = makeAccount({
    id: "user-guest",
    username: "guest",
    role: "worker",
    orgGroup: "Toàn tổ"
  });
  const profileA = makeProfile({ id: "user-a", orgGroup: "Nhóm A" });
  const profileB = makeProfile({ id: "user-b", orgGroup: "Nhóm B" });
  const taskA: Task = {
    id: "task-a",
    stt: 1,
    wo: "WO-A",
    tagname: "TAG-A",
    taskName: "Task A",
    nhom: "DK-A",
    donVi: "AMONIA",
    section: "1000",
    duration: "1d",
    priority: 1,
    startDate: "",
    finishDate: "",
    resourceName: "A",
    nhomTruong: "",
    assignedTo: profileA.id,
    reporterId: profileA.id,
    isCancelled: false,
    cancelReason: ""
  };
  const taskB = { ...taskA, id: "task-b", donVi: "UREA", assignedTo: profileB.id };

  it("được xem toàn tổ nhưng không có quyền quản lý hoặc báo cáo", () => {
    expect(isGlobalReadOnlyAccount(guest)).toBe(true);
    expect(isReadOnlyBdttAccount(guest)).toBe(true);
    expect(canOpenBdttWorkOrders(guest)).toBe(true);
    expect(canViewPersonnelOrg(guest)).toBe(true);
    expect(hasFullOrgScope(guest)).toBe(true);
    expect(canManageBdttTasks(guest)).toBe(false);
    expect(canManagePersonnelOrg(guest)).toBe(false);
    expect(canViewTask(guest, taskA, [profileA, profileB])).toBe(true);
    expect(canViewTask(guest, taskB, [profileA, profileB])).toBe(true);
    expect(canReportBdttTask(guest, taskA, [profileA, profileB])).toBe(false);
  });

  it("nhận đủ task, tiến độ và hồ sơ của toàn tổ", () => {
    const data: AppData = {
      accounts: [guest],
      profiles: [profileA, profileB],
      tasks: [taskA, taskB],
      progress: [
        { taskId: taskA.id, userId: profileA.id, reportDate: "2026-09-21", percent: 25, note: "" },
        { taskId: taskB.id, userId: profileB.id, reportDate: "2026-09-21", percent: 50, note: "" }
      ],
      dailySnapshots: [],
      offlineQueue: [],
      activeUserId: guest.id
    };

    expect(getScopedAppData(data, guest)).toBe(data);
  });
});
