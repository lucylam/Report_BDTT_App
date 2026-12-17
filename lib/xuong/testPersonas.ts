/**
 * Danh sách vai trò giả lập (đóng vai) cho Chế độ Test — lấy đúng nhân sự thật của Xưởng Điều khiển (Supabase core_employees).
 * Mọi thao tác trong Chế độ Test chỉ lưu ở localStorage, không đụng dữ liệu thật trên Supabase.
 */
import { formatXuongUnitLabel } from "@/lib/xuong/navigation";
import type { DbPersonnelRows } from "@/lib/xuong/personnel";
import { unitHeadTitle, XUONG_ROLE_LABELS, xuongRoleLabel } from "@/lib/xuong/permissions";
import type { XuongActor, XuongRole } from "@/lib/xuong/types";

export interface TestPersona {
  readonly id: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly summary: string;
  readonly actor: XuongActor;
}

const role = (r: XuongRole, scopeUnitId: string | null = null, scopeCrew: number | null = null) => ({
  role: r,
  scopeUnitId,
  validFrom: "2026-01-01",
  validTo: null,
  ...(scopeCrew ? { scopeCrew } : {})
});

export const TEST_PERSONAS: readonly TestPersona[] = [
  {
    id: "qd",
    label: "Quản đốc (Toàn Xưởng)",
    shortLabel: "Quản đốc",
    summary: "Xem cả 3 đội · Nhận thông báo khi đội gửi báo cáo tuần · Nhận xét & Duyệt chốt Báo cáo Xưởng.",
    actor: {
      employeeId: "000101",
      profileId: "test-qd",
      fullName: "Quách Kía",
      title: "Quản đốc",
      workMode: "office",
      unitId: "nvx",
      unitName: "Nhân viên Xưởng",
      roles: [role("manager")]
    }
  },
  {
    id: "tong_hop",
    label: "Người tổng hợp (Toàn Xưởng)",
    shortLabel: "Tổng hợp",
    summary: "Xem cả 3 đội · Rà câu chữ & Chuyển Quản đốc Báo cáo Xưởng (không tự duyệt chốt).",
    actor: {
      employeeId: "001496",
      profileId: "test-th",
      fullName: "Lâm Phùng Phước Vinh",
      title: "Kỹ sư",
      workMode: "office",
      unitId: "nvx",
      unitName: "Nhân viên Xưởng",
      roles: [role("coordinator"), role("admin")]
    }
  },
  {
    id: "dt_tbdl",
    label: "Đội trưởng TBĐL",
    shortLabel: "ĐT TBĐL",
    summary: "Nhập Sổ sống TBĐL · Bấm Gửi Quản đốc (chốt tuần) · Xem Tổng quan Xưởng.",
    actor: {
      employeeId: "000332",
      profileId: "test-dt-tbdl",
      fullName: "Nguyễn Thanh Hải",
      title: "Đội trưởng",
      workMode: "office",
      unitId: "tbdl",
      unitName: "Đội TB Đo lường",
      roles: [role("unit_head", "tbdl")]
    }
  },
  {
    id: "tt_tbdl",
    label: "Tổ trưởng TBĐL",
    shortLabel: "TT TBĐL",
    summary: "Được nhập Sổ sống & số liệu tuần của TBĐL · KHÔNG có nút Gửi Quản đốc.",
    actor: {
      employeeId: "000248",
      profileId: "test-tt-tbdl",
      fullName: "Trần Chí Bằng",
      title: "Tổ trưởng",
      workMode: "office",
      unitId: "tbdl",
      unitName: "Đội TB Đo lường",
      roles: []
    }
  },
  {
    id: "dt_tbch",
    label: "Đội trưởng TBCH",
    shortLabel: "ĐT TBCH",
    summary: "Nhập Sổ sống TBCH · Bấm Gửi Quản đốc · Xem Tổng quan Xưởng.",
    actor: {
      employeeId: "000126",
      profileId: "test-dt-tbch",
      fullName: "Lý Ngọc Lĩnh",
      title: "Đội trưởng",
      workMode: "office",
      unitId: "tbch",
      unitName: "Đội TB Chấp hành",
      roles: [role("unit_head", "tbch")]
    }
  },
  {
    id: "dt_tbhtdk",
    label: "Đội trưởng TBHTĐK",
    shortLabel: "ĐT TBHTĐK",
    summary: "Nhập Sổ sống TBHTĐK · Bấm Gửi Quản đốc · Xem Tổng quan Xưởng.",
    actor: {
      employeeId: "000125",
      profileId: "test-dt-tbhtdk",
      fullName: "Võ Quang Minh",
      title: "Đội trưởng",
      workMode: "office",
      unitId: "tbhtdk",
      unitName: "Đội TB Hệ thống điều khiển",
      roles: [role("unit_head", "tbhtdk")]
    }
  },
  {
    id: "tt_tructa",
    label: "Tổ trưởng TC (Trực ca ĐK)",
    shortLabel: "TT Trực ca",
    summary: "Tổ trưởng TC: sửa kế hoạch cả tổ, duyệt cấp 1 gửi Quản đốc, ủy quyền. Kiêm Tổ trưởng kíp 4.",
    actor: {
      employeeId: "000103",
      profileId: "test-tt-tructa",
      fullName: "Trịnh Thạnh Lợi",
      title: "Tổ trưởng",
      workMode: "shift",
      unitId: "tructa",
      unitName: "Tổ Trực ca điều khiển",
      roles: [role("unit_head", "tructa"), role("crew_head", "tructa", 4)]
    }
  },
  {
    id: "ktv_tbdl",
    label: "KTV (Đội TBĐL)",
    shortLabel: "KTV TBĐL",
    summary: "Chỉ xem báo cáo và danh sách nhân sự Đội TBĐL · Không có nút sửa hay gửi.",
    actor: {
      employeeId: "000329",
      profileId: "test-ktv",
      fullName: "Huỳnh Chí Hiền",
      title: "Kỹ thuật viên",
      workMode: "office",
      unitId: "tbdl",
      unitName: "Đội TB Đo lường",
      roles: []
    }
  }
];

export const getTestPersona = (id: string | null | undefined): TestPersona =>
  ALL_TEST_PERSONAS.find((p) => p.id === id || p.actor.employeeId === id) ?? TEST_PERSONAS[2];

export const toTestXuongMe = (persona: TestPersona) => {
  const { actor } = persona;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
  const nameOf = (id: string): string => ALL_TEST_PERSONAS.find((p) => p.actor.employeeId === id)?.actor.fullName ?? id;
  const roles = actor.roles
    .filter((r) => r.validFrom <= today && (r.validTo === null || r.validTo >= today))
    .map((r) => ({
      role: r.role,
      label: xuongRoleLabel(r.role, r.scopeUnitId, r.scopeCrew),
      scopeUnitId: r.scopeUnitId,
      scopeCrew: r.scopeCrew ?? null,
      validTo: r.validTo,
      delegatedBy: r.delegatedBy ?? null,
      delegatedByName: r.delegatedBy ? nameOf(r.delegatedBy) : null
    }));
  const viewAllUnits = actor.roles.some((r) => r.role === "manager" || r.role === "deputy_manager" || r.role === "coordinator");
  return {
    ok: true as const,
    actor: {
      employeeId: actor.employeeId,
      fullName: actor.fullName,
      title: actor.title,
      unitId: actor.unitId,
      unitName: actor.unitName,
      roles
    },
    scopeLabel: viewAllUnits ? "Phạm vi: Toàn Xưởng" : actor.unitName ? `Phạm vi: ${actor.unitName}` : "",
    access: {
      viewAllUnits,
      configAdmin: actor.roles.some((r) => r.role === "admin"),
      auditView: viewAllUnits || actor.roles.some((r) => r.role === "unit_head")
    }
  };
};

/** Danh sách nhân sự thật Xưởng Điều khiển (55 CBCNV) dùng trong Chế độ Test để lọc phạm vi chuẩn. */
const RAW_EMPLOYEES: readonly [string, string, string, "office" | "shift", string, number | null][] = [
  ["000126", "Lý Ngọc Lĩnh", "Đội trưởng", "office", "tbch", null],
  ["000172", "Nguyễn Văn Vũ", "Kỹ sư", "office", "tbch", null],
  ["000246", "Phạm Minh Nhật", "Kỹ sư", "office", "tbch", null],
  ["000247", "Phạm Văn Tuyên", "Kỹ sư", "office", "tbch", null],
  ["000331", "Nguyễn Ngọc Sơn", "Kỹ thuật viên", "office", "tbch", null],
  ["000333", "Nguyễn Văn Bình", "Tổ trưởng", "office", "tbch", null],
  ["000465", "Lê Đình Sơn", "Kỹ thuật viên", "office", "tbch", null],
  ["000466", "Đào Văn Khanh", "Kỹ thuật viên", "office", "tbch", null],
  ["000469", "Dương Văn Hằng", "Kỹ thuật viên", "office", "tbch", null],
  ["001038", "Hữu Văn Cưng", "Kỹ sư", "office", "tbch", null],
  ["001088", "Hồ Đức Trung", "Kỹ thuật viên", "office", "tbch", null],
  ["001270", "Lê Hữu Duyên", "Kỹ thuật viên", "office", "tbch", null],
  ["001416", "Ngô Thanh Lâm", "Kỹ thuật viên", "office", "tbch", null],
  ["001422", "Trương Đức Anh", "Kỹ thuật viên", "office", "tbch", null],
  ["000125", "Võ Quang Minh", "Đội trưởng", "office", "tbhtdk", null],
  ["000128", "Trịnh Văn Kiều", "Tổ trưởng", "office", "tbhtdk", null],
  ["000330", "Nguyễn Hữu Tiến", "Kỹ thuật viên", "office", "tbhtdk", null],
  ["000470", "Lê Bá Tứ", "Kỹ thuật viên", "office", "tbhtdk", null],
  ["001124", "Nguyễn Cao Minh", "Kỹ sư", "office", "tbhtdk", null],
  ["001207", "Phan Trung Kiên", "Kỹ thuật viên", "office", "tbhtdk", null],
  ["001262", "Phạm Thanh Quyền", "Kỹ sư", "office", "tbhtdk", null],
  ["001298", "Nguyễn Mạnh Quỳnh", "Kỹ sư", "office", "tbhtdk", null],
  ["001304", "Nguyễn Văn Đình", "Kỹ thuật viên", "office", "tbhtdk", null],
  ["001373", "Lê Minh Hải", "Kỹ sư", "office", "tbhtdk", null],
  ["000248", "Trần Chí Bằng", "Tổ trưởng", "office", "tbdl", null],
  ["000329", "Huỳnh Chí Hiền", "Kỹ thuật viên", "office", "tbdl", null],
  ["000332", "Nguyễn Thanh Hải", "Đội trưởng", "office", "tbdl", null],
  ["000334", "Phan Thanh Sang", "Kỹ sư", "office", "tbdl", null],
  ["000350", "Trần Nhựt Quang", "Kỹ thuật viên", "office", "tbdl", null],
  ["000682", "Cù Minh Thành", "Kỹ thuật viên", "office", "tbdl", null],
  ["000881", "Lưu Quang Linh", "Kỹ thuật viên", "office", "tbdl", null],
  ["001068", "Đàm Trung Hiếu", "Kỹ thuật viên", "office", "tbdl", null],
  ["001160", "Võ Minh Hoàng", "Kỹ sư", "office", "tbdl", null],
  ["001260", "Trần Trương Kiên", "Kỹ thuật viên", "office", "tbdl", null],
  ["001261", "Nguyễn Văn Ngà", "Kỹ thuật viên", "office", "tbdl", null],
  ["001382", "Trịnh Phước Tùng", "Kỹ thuật viên", "office", "tbdl", null],
  ["000097", "Dương Quốc Thạnh", "Tổ trưởng", "shift", "tructa", 3],
  ["000099", "Nguyễn Tấn Đời", "Tổ trưởng", "shift", "tructa", 1],
  ["000100", "Phạm Quyết Chiến", "Tổ trưởng", "shift", "tructa", 2],
  ["000103", "Trịnh Thạnh Lợi", "Tổ trưởng", "shift", "tructa", 4],
  ["000327", "Nguyễn Quốc Toản", "Kỹ thuật viên", "shift", "tructa", 1],
  ["000328", "Đinh Văn Triển", "Kỹ thuật viên", "shift", "tructa", 2],
  ["000467", "Dương Chí Chiến", "Kỹ thuật viên", "shift", "tructa", 1],
  ["000471", "Nguyễn Mạnh Trung", "Kỹ thuật viên", "shift", "tructa", 4],
  ["000472", "Nguyễn Văn Hiếu", "Kỹ thuật viên", "shift", "tructa", 3],
  ["000473", "Trịnh Tấn Hưng", "Kỹ thuật viên", "shift", "tructa", 4],
  ["000935", "Trần Trung Hiếu", "Kỹ thuật viên", "shift", "tructa", 1],
  ["000952", "Đặng Trung Hậu", "Kỹ thuật viên", "shift", "tructa", 3],
  ["001083", "Đào Văn Thành", "Kỹ thuật viên", "shift", "tructa", 2],
  ["001303", "Trần Khánh Hòa", "Kỹ thuật viên", "shift", "tructa", 4],
  ["000101", "Quách Kía", "Quản đốc", "office", "nvx", null],
  ["000326", "Trần Tuyết Quyên", "Cán sự", "office", "nvx", null],
  ["000685", "Nguyễn Hoàng Mai", "Kỹ thuật viên", "office", "nvx", null],
  ["001496", "Lâm Phùng Phước Vinh", "Kỹ sư", "office", "nvx", null],
  ["001506", "Mai Thái Bảo", "Kỹ sư", "office", "nvx", null]
];

export const SEED_PERSONNEL_ROWS: DbPersonnelRows = {
  units: [
    { id: "tbch", name: "Đội TB Chấp hành", short_name: "TBCH", kind: "team", parent_id: null, sort: 1 },
    { id: "tbhtdk", name: "Đội TB Hệ thống điều khiển", short_name: "TBHTĐK", kind: "team", parent_id: null, sort: 2 },
    { id: "tbdl", name: "Đội TB Đo lường", short_name: "TBĐL", kind: "team", parent_id: null, sort: 3 },
    { id: "tructa", name: "Tổ Trực ca điều khiển", short_name: "TCĐK", kind: "section", parent_id: null, sort: 4 },
    { id: "nvx", name: "Nhân viên Xưởng", short_name: "XĐK", kind: "group", parent_id: null, sort: 5 }
  ],
  employees: RAW_EMPLOYEES.map(([id, full_name, title, work_mode]) => ({
    id,
    full_name,
    title,
    work_mode,
    auth_user_id: `auth-${id}`
  })),
  assignments: RAW_EMPLOYEES.map(([employee_id, , , , org_unit_id, crew]) => ({
    employee_id,
    org_unit_id,
    crew,
    valid_from: "2026-01-01",
    valid_to: null
  })),
  roles: [
    { employee_id: "000101", role: "manager", scope_unit_id: null, valid_from: "2026-01-01", valid_to: null },
    { employee_id: "001496", role: "coordinator", scope_unit_id: null, valid_from: "2026-01-01", valid_to: null },
    { employee_id: "001496", role: "admin", scope_unit_id: null, valid_from: "2026-01-01", valid_to: null },
    { employee_id: "000332", role: "unit_head", scope_unit_id: "tbdl", valid_from: "2026-01-01", valid_to: null },
    { employee_id: "000126", role: "unit_head", scope_unit_id: "tbch", valid_from: "2026-01-01", valid_to: null },
    { employee_id: "000125", role: "unit_head", scope_unit_id: "tbhtdk", valid_from: "2026-01-01", valid_to: null },
    { employee_id: "000103", role: "unit_head", scope_unit_id: "tructa", valid_from: "2026-01-01", valid_to: null },
    // Tổ trưởng kíp (phân kíp thật 17/12/2026)
    { employee_id: "000099", role: "crew_head", scope_unit_id: "tructa", scope_crew: 1, valid_from: "2026-01-01", valid_to: null },
    { employee_id: "000100", role: "crew_head", scope_unit_id: "tructa", scope_crew: 2, valid_from: "2026-01-01", valid_to: null },
    { employee_id: "000097", role: "crew_head", scope_unit_id: "tructa", scope_crew: 3, valid_from: "2026-01-01", valid_to: null },
    { employee_id: "000103", role: "crew_head", scope_unit_id: "tructa", scope_crew: 4, valid_from: "2026-01-01", valid_to: null }
  ]
};

export interface TestPersonaGroup {
  readonly unitId: string;
  readonly unitLabel: string;
  readonly personas: readonly TestPersona[];
}

const PRESET_BY_EMPLOYEE_ID = new Map<string, TestPersona>(TEST_PERSONAS.map((p) => [p.actor.employeeId, p]));
const CREW_BY_EMPLOYEE_ID = new Map<string, number | null>(RAW_EMPLOYEES.map(([id, , , , , crew]) => [id, crew]));
const UNIT_META_BY_ID = new Map(SEED_PERSONNEL_ROWS.units.map((u) => [u.id, u]));
const ROLES_BY_EMPLOYEE_ID = new Map<string, XuongActor["roles"][number][]>();

for (const row of SEED_PERSONNEL_ROWS.roles) {
  const list = ROLES_BY_EMPLOYEE_ID.get(row.employee_id) ?? [];
  list.push(role(row.role as XuongRole, row.scope_unit_id, row.scope_crew ?? null));
  ROLES_BY_EMPLOYEE_ID.set(row.employee_id, list);
}

const TITLE_RANK: Readonly<Record<string, number>> = {
  "Quản đốc": 1,
  "Phó Quản đốc": 2,
  "Đội trưởng": 3,
  "Tổ trưởng": 4,
  "Kỹ sư": 5,
  "Cán sự": 6,
  "Kỹ thuật viên": 7
};

const UNIT_GROUP_ORDER = ["nvx", "tbch", "tbhtdk", "tbdl", "tructa"] as const;

const buildSummaryForEmployee = (
  title: string,
  unitId: string,
  unitName: string,
  crew: number | null,
  roles: readonly XuongActor["roles"][number][]
): string => {
  if (unitId === "tructa") {
    if (roles.some((r) => r.role === "crew_head")) {
      return `Tổ trưởng kíp ${crew ?? ""} · Sửa kế hoạch làm việc các thành viên kíp mình khi bảng đang nhập.`;
    }
    return `Tổ Trực ca điều khiển${crew ? ` (Kíp ${crew})` : ""} · Xem nhân sự và kế hoạch nghỉ phép ca kíp.`;
  }
  const headRole = roles.find((r) => r.role === "unit_head");
  if (headRole) {
    return `${unitHeadTitle(headRole.scopeUnitId)} ${unitName} · Nhập Sổ sống, Gửi Quản đốc & duyệt kế hoạch làm việc cấp 1.`;
  }
  if (title === "Tổ trưởng") {
    return `Tổ trưởng ${unitName} · Nhập Sổ sống & số liệu tuần, xác nhận nghỉ phép.`;
  }
  if (unitId === "nvx") {
    return "Khối Xưởng Điều khiển · Xem danh sách nhân sự và kế hoạch nghỉ phép.";
  }
  return `CBCNV ${unitName} · Xem báo cáo tuần, nhân sự và tự điền kế hoạch nghỉ phép.`;
};

/** Đầy đủ 55 CBCNV trong Xưởng Điều khiển dùng cho Chế độ Test. */
export const ALL_TEST_PERSONAS: readonly TestPersona[] = RAW_EMPLOYEES.map(
  ([employeeId, fullName, title, workMode, unitId, crew]) => {
    const preset = PRESET_BY_EMPLOYEE_ID.get(employeeId);
    if (preset) return preset;
    const unitMeta = UNIT_META_BY_ID.get(unitId);
    const unitName = unitMeta?.name ?? null;
    const shortUnit = unitMeta?.short_name ?? unitId.toUpperCase();
    const roles = ROLES_BY_EMPLOYEE_ID.get(employeeId) ?? [];
    const crewSuffix = crew ? ` · Kíp ${crew}` : "";
    return {
      id: employeeId,
      label: `${fullName} · ${title} (${shortUnit}${crewSuffix})`,
      shortLabel: `${fullName} (${shortUnit})`,
      summary: buildSummaryForEmployee(title, unitId, unitName ?? shortUnit, crew, roles),
      actor: {
        employeeId,
        profileId: `test-${employeeId}`,
        fullName,
        title,
        workMode,
        unitId,
        unitName,
        roles
      }
    };
  }
);

const SHORT_ROLE_LABELS: Readonly<Record<XuongRole, string>> = {
  manager: "Quản đốc",
  deputy_manager: "Phó QĐ",
  coordinator: "Tổng hợp",
  unit_head: "Đội/Tổ trưởng",
  admin: "Quản trị",
  crew_head: "Tổ trưởng kíp"
};

/** Nhãn hiển thị gọn rõ trong dropdown chọn 55 CBCNV. */
export const formatTestPersonaOption = (persona: TestPersona, crew?: number | null): string => {
  const { actor } = persona;
  const resolvedCrew = crew === undefined ? (CREW_BY_EMPLOYEE_ID.get(actor.employeeId) ?? null) : crew;
  const roleNotes = actor.roles.filter((r) => r.role !== "crew_head").map((r) => SHORT_ROLE_LABELS[r.role] ?? XUONG_ROLE_LABELS[r.role]);
  if (actor.roles.some((r) => r.role === "crew_head")) roleNotes.push("Tổ trưởng kíp");
  if (resolvedCrew) roleNotes.push(`Kíp ${resolvedCrew}`);
  const suffix = roleNotes.length > 0 ? ` (${roleNotes.join(" · ")})` : "";
  return `${actor.fullName} · ${actor.employeeId} — ${actor.title}${suffix}`;
};

/** Nhóm toàn bộ 55 CBCNV theo 5 đơn vị, sắp xếp theo cấp bậc và MSNV. */
export const TEST_PERSONA_GROUPS: readonly TestPersonaGroup[] = UNIT_GROUP_ORDER.map((unitId) => {
  const unitMeta = UNIT_META_BY_ID.get(unitId);
  const personas = ALL_TEST_PERSONAS.filter((p) => p.actor.unitId === unitId).sort((a, b) => {
    const rankDiff = (TITLE_RANK[a.actor.title] ?? 99) - (TITLE_RANK[b.actor.title] ?? 99);
    if (rankDiff !== 0) return rankDiff;
    const roleDiff = b.actor.roles.length - a.actor.roles.length;
    if (roleDiff !== 0) return roleDiff;
    return a.actor.employeeId.localeCompare(b.actor.employeeId);
  });
  return {
    unitId,
    unitLabel: formatXuongUnitLabel(unitId, unitMeta?.name ?? null),
    personas
  };
}).filter((group) => group.personas.length > 0);
