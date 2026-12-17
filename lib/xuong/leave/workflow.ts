/**
 * Quy trình bảng tháng (docs/03 mục 5) và quyền theo trạng thái (docs/02 mục 4).
 * Hàm thuần: API server và giao diện dùng chung để quyết định ai sửa/duyệt được gì.
 */
import { canApproveOwnPlan, canXuong, isXuongManager, unitHeadTitle } from "@/lib/xuong/permissions";
import type { XuongActor } from "@/lib/xuong/types";
import type { LeavePlanStatus } from "@/lib/xuong/leave/types";

export const NVX_UNIT = "nvx";

export const LEAVE_STATUS_LABELS: Readonly<Record<LeavePlanStatus, string>> = {
  draft: "Đang nhập",
  pending: "Chờ Quản đốc",
  approved: "Đã duyệt",
  returned: "Bị trả lại"
};

export interface PlanRef {
  readonly unitId: string;
  readonly status: LeavePlanStatus;
}

/**
 * Quản đốc không cần "Xác nhận đã điền" dòng của mình (anh Vinh chốt 16/12/2026):
 * dòng QĐ không tính vào số đã xác nhận và không hiện nút xác nhận.
 */
export const needsLeaveConfirm = (person: { readonly title: string }): boolean => person.title.trim() !== "Quản đốc";

const isOpen = (status: LeavePlanStatus): boolean => status === "draft" || status === "returned";

/**
 * Sửa ô/ghi chú một dòng:
 * - CBCNV: dòng mình, khi bảng đang nhập/bị trả lại.
 * - Trưởng đơn vị: cả đơn vị, trước khi QĐ duyệt (nhập, trả lại, chờ QĐ).
 * - QĐ/PQĐ: mọi đơn vị, trước khi duyệt.
 * - Tổ trưởng kíp (Tổ trực ca): dòng các thành viên kíp mình, khi bảng đang nhập/bị trả lại
 *   (trước khi Tổ trưởng TC duyệt) — anh Vinh chốt 17/12/2026.
 * - Bảng đã duyệt: không ai (chỉ qua đề nghị đổi hoặc QĐ mở lại).
 */
export const canEditLeaveRow = (
  actor: XuongActor | null,
  plan: PlanRef,
  ownerId: string,
  today?: string,
  ownerCrew?: number | null
): boolean => {
  if (!actor || plan.status === "approved") return false;
  if (canXuong(actor, "plan.editUnit", { unitId: plan.unitId, today })) return true;
  if (!isOpen(plan.status)) return false;
  return (
    canXuong(actor, "plan.editOwnRow", { ownerId, today }) ||
    canXuong(actor, "plan.editCrew", { unitId: plan.unitId, crew: ownerCrew ?? null, today })
  );
};

export type LeavePlanAction =
  | "confirm"
  | "unconfirm"
  | "approveL1"
  | "approveL2"
  | "return"
  | "reopen"
  | "setToTrinh";

export interface PlanActionContext {
  readonly actor: XuongActor | null;
  readonly plan: PlanRef;
  /** Mã NV các dòng trong bảng (kiểm "không tự duyệt của mình"). */
  readonly rowOwnerIds: readonly string[];
  /** Số lỗi chặn duyệt (kiểm tra tự động). */
  readonly errorCount: number;
  readonly reason?: string | null;
  readonly today?: string;
}

export type PlanActionResult =
  | { readonly ok: true; readonly nextStatus: LeavePlanStatus }
  | { readonly ok: false; readonly status: 400 | 403 | 409; readonly error: string };

const deny = (error: string): PlanActionResult => ({ ok: false, status: 403, error });
const conflict = (error: string): PlanActionResult => ({ ok: false, status: 409, error });

/** Kiểm một thao tác trên bảng; trả trạng thái mới nếu được phép. */
export const checkPlanAction = (action: LeavePlanAction, context: PlanActionContext): PlanActionResult => {
  const { actor, plan, today } = context;
  if (!actor) return { ok: false, status: 403, error: "Chưa đăng nhập Cổng Xưởng." };
  const unitId = plan.unitId;
  const reason = context.reason?.trim() ?? "";
  const ownRow = context.rowOwnerIds.includes(actor.employeeId);

  switch (action) {
    case "confirm":
    case "unconfirm":
      if (!ownRow) return deny("Bạn không có dòng trong bảng này.");
      if (!isOpen(plan.status)) return conflict("Bảng không còn ở trạng thái đang nhập.");
      return { ok: true, nextStatus: plan.status };
    case "approveL1":
      if (unitId === NVX_UNIT) return conflict("Nhân viên Xưởng do Quản đốc duyệt thẳng.");
      if (!canXuong(actor, "plan.approveL1", { unitId, today })) return deny(`Chỉ ${unitHeadTitle(unitId)} duyệt cấp 1.`);
      if (!isOpen(plan.status)) return conflict(`Bảng không ở trạng thái chờ ${unitHeadTitle(unitId)} duyệt.`);
      if (context.errorCount > 0) return { ok: false, status: 400, error: `Còn ${context.errorCount} lỗi, sửa trước khi duyệt.` };
      return { ok: true, nextStatus: "pending" };
    case "approveL2": {
      if (!canXuong(actor, "plan.approveL2", { unitId, today })) return deny("Chỉ Quản đốc duyệt cấp 2.");
      const ready = plan.status === "pending" || (unitId === NVX_UNIT && isOpen(plan.status));
      if (!ready) return conflict(`Bảng chưa được ${unitHeadTitle(unitId)} duyệt.`);
      if (ownRow && !canApproveOwnPlan(actor, today)) return deny("Không tự duyệt kế hoạch có dòng của mình.");
      if (context.errorCount > 0) return { ok: false, status: 400, error: `Còn ${context.errorCount} lỗi, sửa trước khi duyệt.` };
      return { ok: true, nextStatus: "approved" };
    }
    case "return":
      if (!isXuongManager(actor, today)) return deny("Chỉ Quản đốc trả lại kế hoạch.");
      if (!(plan.status === "pending" || (unitId === NVX_UNIT && isOpen(plan.status)))) {
        return conflict("Chỉ trả lại bảng đang chờ Quản đốc duyệt.");
      }
      if (!reason) return { ok: false, status: 400, error: "Nhập lý do trả lại." };
      return { ok: true, nextStatus: "returned" };
    case "reopen":
      if (!isXuongManager(actor, today)) return deny("Chỉ Quản đốc mở lại bảng đã duyệt.");
      if (plan.status !== "approved") return conflict("Bảng chưa duyệt, không cần mở lại.");
      if (!reason) return { ok: false, status: 400, error: "Nhập lý do mở lại." };
      return { ok: true, nextStatus: "draft" };
    case "setToTrinh":
      if (!canXuong(actor, "annex.export", { unitId, today })) return deny("Bạn không xuất phụ lục của đơn vị này.");
      return { ok: true, nextStatus: plan.status };
    default:
      return { ok: false, status: 400, error: "Thao tác không hợp lệ." };
  }
};

/** Đề nghị đổi: CBCNV, dòng mình, bảng đã duyệt. */
export const canRequestLeaveChange = (actor: XuongActor | null, plan: PlanRef, ownerId: string, today?: string): boolean =>
  plan.status === "approved" && canXuong(actor, "plan.requestChange", { ownerId, today });

/** Duyệt đề nghị đổi: trưởng đơn vị (đơn vị mình) hoặc QĐ; không tự duyệt của mình (trừ QĐ). */
export const canDecideLeaveChange = (
  actor: XuongActor | null,
  unitId: string,
  requesterId: string,
  today?: string
): boolean => {
  if (!canXuong(actor, "plan.decideChange", { unitId, today })) return false;
  if (actor?.employeeId === requesterId) return canApproveOwnPlan(actor, today);
  return true;
};

/** Áp các thay đổi ô lên dòng hiện tại (bản sao). Ô ngoài phạm vi tháng bị bỏ qua. */
export const applyCellChanges = (
  cells: readonly string[],
  changes: readonly { readonly day: number; readonly value: string }[]
): { readonly cells: string[]; readonly changed: { day: number; old: string; value: string }[] } => {
  const next = [...cells];
  const changed: { day: number; old: string; value: string }[] = [];
  for (const change of changes) {
    if (!Number.isInteger(change.day) || change.day < 0 || change.day >= next.length) continue;
    const old = next[change.day] ?? "";
    if (old === change.value) continue;
    next[change.day] = change.value;
    const existing = changed.find((item) => item.day === change.day);
    if (existing) existing.value = change.value;
    else changed.push({ day: change.day, old, value: change.value });
  }
  return { cells: next, changed: changed.filter((item) => item.old !== item.value) };
};

/** Thứ tự dòng: chức danh (QĐ → Đội trưởng → Tổ trưởng → Kỹ sư → Cán sự → KTV), rồi tên (chữ cuối). */
const TITLE_RANK = ["Quản đốc", "Phó Quản đốc", "Đội trưởng", "Tổ trưởng", "Kỹ sư", "Cán sự", "Kỹ thuật viên"];
const givenName = (fullName: string): string => fullName.trim().split(/\s+/).pop() ?? fullName;

export const compareLeavePeople = (
  a: { readonly title: string; readonly fullName: string; readonly id: string },
  b: { readonly title: string; readonly fullName: string; readonly id: string }
): number => {
  const rank = (title: string): number => {
    const index = TITLE_RANK.findIndex((item) => item.toLowerCase() === title.toLowerCase());
    return index < 0 ? TITLE_RANK.length : index;
  };
  return (
    rank(a.title) - rank(b.title) ||
    givenName(a.fullName).localeCompare(givenName(b.fullName), "vi") ||
    a.fullName.localeCompare(b.fullName, "vi") ||
    a.id.localeCompare(b.id)
  );
};
