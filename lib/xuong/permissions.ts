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
  | "role.manage"
  | "role.viewDelegations";

export interface XuongCheckOptions {
  /** Đơn vị của dữ liệu đang thao tác. */
  readonly unitId?: string | null;
  /** Chủ dòng/việc (mã NV). */
  readonly ownerId?: string | null;
  /** Người được giao việc. */
  readonly assigneeId?: string | null;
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
    case "role.viewDelegations":
      return manager || hasXuongRole(actor, "admin", null, today) || hasXuongRole(actor, "unit_head", null, today);
    case "role.manage":
      return hasXuongRole(actor, "admin", null, today);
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
  unit_head: "Trưởng đơn vị",
  coordinator: "Tổng hợp",
  admin: "Quản trị cấu hình"
};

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

/** Chỉ trưởng đơn vị chính thức được ủy quyền trong đơn vị thuộc phạm vi của mình. */
export const delegationUnits = (actor: XuongActor | null, today = getXuongToday()): readonly string[] =>
  isXuongManager(actor, today) ? [] : actor?.roles.filter(r => r.role === "unit_head" && r.validFrom <= today && r.validTo === null && r.scopeUnitId === actor.unitId)
    .flatMap(r => r.scopeUnitId ? [r.scopeUnitId] : []) ?? [];
