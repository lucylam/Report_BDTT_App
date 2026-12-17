/**
 * Phân quyền Cổng Xưởng: ma trận docs/cong-quan-ly-xuong/docs/02 mục 4.
 * Module Xưởng KHÔNG dùng lib/permissions.ts (quyền gắn cứng theo tên của BDTT).
 * Mọi API /api/xuong/* gọi canXuong(...) trước khi đọc/ghi bằng service role.
 */
import type { XuongActor, XuongRole } from "@/lib/xuong/types";

export const XUONG_TIME_ZONE = "Asia/Ho_Chi_Minh";
export const NVX_UNIT_ID = "nvx";

export type XuongAction =
  | "plan.view"
  | "plan.editOwnRow"
  | "plan.editUnit"
  | "plan.editCrew"
  | "plan.confirmOwnRow"
  | "plan.approveL1"
  | "plan.approveL2"
  | "plan.requestChange"
  | "plan.decideChange"
  | "leave.lookup"
  | "annex.export"
  | "balance.viewOwn"
  | "balance.viewUnit"
  | "balance.edit"
  | "task.create"
  | "task.updateAssigned"
  | "task.updateUnit"
  | "weekly.send"
  | "weekly.receive"
  | "xuongReport.compose"
  | "xuongReport.approve"
  | "config.edit"
  | "config.editHolidaysQuota"
  | "audit.view"
  | "personnel.view"
  | "account.resetPassword"
  | "account.manageStatus"
  | "role.manage";

export interface XuongCheckOptions {
  /** Đơn vị của dữ liệu đang thao tác. */
  readonly unitId?: string | null;
  /** Chủ dòng/việc (mã NV). */
  readonly ownerId?: string | null;
  /** Người được giao việc. */
  readonly assigneeId?: string | null;
  /** Kíp trực ca của chủ dòng (xét quyền Tổ trưởng kíp). */
  readonly crew?: number | null;
  /** Ngày xét hiệu lực vai trò (yyyy-mm-dd), mặc định hôm nay giờ VN. */
  readonly today?: string;
}

export const getXuongToday = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: XUONG_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(now);

export const hasXuongRole = (
  actor: XuongActor | null,
  role: XuongRole,
  unitId?: string | null,
  today: string = getXuongToday()
): boolean => {
  if (!actor) return false;
  return actor.roles.some(
    (item) =>
      item.role === role &&
      item.validFrom <= today &&
      (item.validTo === null || item.validTo >= today) &&
      (item.scopeUnitId === null || !unitId || item.scopeUnitId === unitId)
  );
};

/** QĐ hoặc PQĐ (ủy quyền có thời hạn nằm trong roles). */
export const isXuongManager = (actor: XuongActor | null, today?: string): boolean =>
  hasXuongRole(actor, "manager", null, today) ||
  hasXuongRole(actor, "deputy_manager", null, today);

export const isXuongViewer = (actor: XuongActor | null, today?: string): boolean =>
  isXuongManager(actor, today) || hasXuongRole(actor, "coordinator", null, today);

const isUnitLead = (actor: XuongActor | null, unitId: string | null | undefined, today?: string): boolean =>
  Boolean(unitId) && hasXuongRole(actor, "unit_head", unitId, today);

/** Tổ trưởng kíp (crew_head) của đúng đơn vị và kíp, còn hiệu lực. */
export const isCrewHeadOf = (
  actor: XuongActor | null,
  unitId: string | null | undefined,
  crew: number | null | undefined,
  today: string = getXuongToday()
): boolean =>
  Boolean(actor && unitId && crew) &&
  (actor as XuongActor).roles.some(
    (item) =>
      item.role === "crew_head" &&
      item.scopeUnitId === unitId &&
      item.scopeCrew === crew &&
      item.validFrom <= today &&
      (item.validTo === null || item.validTo >= today)
  );

const isOwnUnit = (actor: XuongActor | null, unitId: string | null | undefined): boolean =>
  Boolean(actor?.unitId && unitId && actor.unitId === unitId);

export const canXuong = (
  actor: XuongActor | null,
  action: XuongAction,
  options: XuongCheckOptions = {}
): boolean => {
  if (!actor) return false;
  const { unitId, ownerId, assigneeId } = options;
  const today = options.today ?? getXuongToday();
  const manager = isXuongManager(actor, today);
  const summarizer = hasXuongRole(actor, "coordinator", null, today);
  const lead = isUnitLead(actor, unitId, today);
  const self = Boolean(ownerId && ownerId === actor.employeeId);

  switch (action) {
    case "plan.view":
      return isOwnUnit(actor, unitId) || lead || summarizer || manager;
    case "plan.editOwnRow":
    case "plan.confirmOwnRow":
    case "plan.requestChange":
    case "balance.viewOwn":
      return self;
    case "plan.editUnit":
      return lead || manager;
    case "plan.editCrew":
      return isCrewHeadOf(actor, unitId, options.crew, today);
    case "plan.approveL1":
      return lead;
    case "plan.approveL2":
      return manager;
    case "plan.decideChange":
    case "leave.lookup":
      return lead || manager;
    case "annex.export":
      return lead || summarizer || manager;
    case "balance.viewUnit":
      return lead || manager || summarizer;
    case "balance.edit":
      return summarizer;
    case "task.create":
      return lead || manager;
    case "task.updateAssigned":
      return Boolean(assigneeId && assigneeId === actor.employeeId);
    case "task.updateUnit":
      return lead;
    case "weekly.send":
      return lead;
    case "weekly.receive":
      return manager;
    case "xuongReport.compose":
      return summarizer || manager;
    case "xuongReport.approve":
      return manager;
    case "config.edit":
      return hasXuongRole(actor, "admin", null, today);
    case "config.editHolidaysQuota":
      return hasXuongRole(actor, "admin", null, today) || summarizer;
    case "audit.view":
      return manager || hasXuongRole(actor, "admin", null, today) || lead;
    case "personnel.view":
      return true;
    case "account.resetPassword":
    case "account.manageStatus":
      return hasXuongRole(actor, "admin", null, today);
    case "role.manage":
      return hasXuongRole(actor, "admin", null, today) || manager;
    default:
      return false;
  }
};

/**
 * Không tự duyệt của mình; ngoại lệ duy nhất: Quản đốc tự duyệt kế hoạch nghỉ phép
 * của mình (anh Vinh chốt 08/12/2026, docs/02 mục 4).
 */
export const canApproveOwnPlan = (actor: XuongActor | null, today?: string): boolean =>
  hasXuongRole(actor, "manager", null, today);

/** Đơn vị người này được xem dữ liệu nghiệp vụ (null = toàn Xưởng). */
export const getViewableUnitIds = (
  actor: XuongActor | null,
  allUnitIds: readonly string[],
  today?: string
): readonly string[] => {
  if (!actor) return [];
  if (isXuongViewer(actor, today)) return [...allUnitIds];
  const ids = new Set<string>();
  if (actor.unitId) ids.add(actor.unitId);
  for (const unitId of allUnitIds) {
    if (isUnitLead(actor, unitId, today)) ids.add(unitId);
  }
  return allUnitIds.filter((id) => ids.has(id));
};

export const XUONG_ROLE_LABELS: Readonly<Record<XuongRole, string>> = {
  manager: "Quản đốc",
  deputy_manager: "Phó Quản đốc",
  unit_head: "Đội/Tổ trưởng",
  coordinator: "Tổng hợp",
  admin: "Quản trị cấu hình",
  crew_head: "Tổ trưởng kíp"
};

/** Tên đúng của người đứng đầu đơn vị (anh Vinh chốt 16/12/2026): Tổ Trực ca → "Tổ trưởng TC", các Đội → "Đội trưởng". */
export const unitHeadTitle = (unitId?: string | null): string =>
  unitId === "tructa" ? "Tổ trưởng TC" : unitId ? "Đội trưởng" : "Đội/Tổ trưởng";

/** Nhãn vai trò; vai trò đứng đầu đơn vị hiện theo đơn vị phụ trách. */
export const xuongRoleLabel = (role: XuongRole, scopeUnitId?: string | null, scopeCrew?: number | null): string =>
  role === "unit_head"
    ? unitHeadTitle(scopeUnitId)
    : role === "crew_head" && scopeCrew
      ? `Tổ trưởng kíp ${scopeCrew}`
      : XUONG_ROLE_LABELS[role];

export const getXuongScopeLabel = (actor: XuongActor | null, today?: string): string => {
  if (!actor) return "Phạm vi: chưa đăng nhập";
  if (isXuongViewer(actor, today)) return "Phạm vi: Toàn Xưởng";
  const leadUnits = actor.roles.filter(
    (item) => item.role === "unit_head" && item.scopeUnitId
  );
  if (leadUnits.some((item) => hasXuongRole(actor, "unit_head", item.scopeUnitId, today))) {
    return `Phạm vi: ${actor.unitName ?? "Đơn vị mình"}`;
  }
  if (hasXuongRole(actor, "admin", null, today)) return "Phạm vi: Cấu hình hệ thống";
  return "Phạm vi: Dòng của tôi";
};
