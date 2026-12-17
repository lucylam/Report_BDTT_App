/**
 * Ủy quyền Đội trưởng / Tổ trưởng TC có thời hạn (anh Vinh chốt 17/12/2026, docs/02 mục 3a).
 *
 * Một lần ủy quyền = một dòng core_role_assignments vai trò `unit_head`, có `valid_from`, `valid_to`
 * và `delegated_by`. canXuong đã xét hạn nên người được ủy quyền có toàn bộ quyền Đội/Tổ trưởng
 * trong thời gian đó; người ủy quyền vẫn giữ quyền. Hàm thuần: API, Chế độ Test và giao diện dùng chung.
 */
import { getXuongToday, hasXuongRole, isXuongManager } from "@/lib/xuong/permissions";
import type { XuongActor, XuongRoleAssignment } from "@/lib/xuong/types";

/** Tối đa số ngày một lần ủy quyền (tính cả ngày đầu, ngày cuối). Tạm: đổi ở đây. */
export const DELEGATION_MAX_DAYS = 30;

/** Đơn vị có Đội/Tổ trưởng để ủy quyền (Nhân viên Xưởng không có). */
export const DELEGATION_UNIT_IDS = ["tbch", "tbhtdk", "tbdl", "tructa"] as const;

export const isRoleActiveOn = (role: Pick<XuongRoleAssignment, "validFrom" | "validTo">, day: string): boolean =>
  role.validFrom <= day && (role.validTo === null || role.validTo >= day);

const isDelegated = (role: XuongRoleAssignment): boolean => Boolean(role.delegatedBy);

/** Đội/Tổ trưởng chính thức (không phải được ủy quyền) của đơn vị, còn hiệu lực. */
export const isOfficialUnitHead = (actor: XuongActor | null, unitId: string, today: string = getXuongToday()): boolean =>
  Boolean(actor?.roles.some((r) => r.role === "unit_head" && r.scopeUnitId === unitId && !isDelegated(r) && isRoleActiveOn(r, today)));

/** Ai tạo/thu hồi ủy quyền của một đơn vị: Đội/Tổ trưởng chính thức, Quản đốc/PQĐ, admin. Người được ủy quyền không ủy quyền tiếp. */
export const canManageDelegation = (actor: XuongActor | null, unitId: string, today: string = getXuongToday()): boolean =>
  (DELEGATION_UNIT_IDS as readonly string[]).includes(unitId) &&
  (isOfficialUnitHead(actor, unitId, today) || isXuongManager(actor, today) || hasXuongRole(actor, "admin", null, today));

/** Các đơn vị người này quản lý ủy quyền được. */
export const delegationUnitsFor = (actor: XuongActor | null, today: string = getXuongToday()): string[] =>
  DELEGATION_UNIT_IDS.filter((unitId) => canManageDelegation(actor, unitId, today));

export interface DelegationTag {
  /** Mã dòng ủy quyền (core_role_assignments.id). */
  readonly id: string | null;
  /** Người đã ủy quyền. */
  readonly thay: string;
  readonly donVi: string;
}

/**
 * Người này đang làm thay ở đơn vị (quyền Đội/Tổ trưởng chỉ đến từ ủy quyền)?
 * Có → trả nhãn để ghi vào nhật ký; giữ quyền chính thức → undefined.
 */
export const onBehalfOf = (
  actor: XuongActor | null,
  unitId: string | null | undefined,
  today: string = getXuongToday()
): DelegationTag | undefined => {
  if (!actor || !unitId || isOfficialUnitHead(actor, unitId, today) || isXuongManager(actor, today)) return undefined;
  const role = actor.roles.find(
    (r) => r.role === "unit_head" && r.scopeUnitId === unitId && isDelegated(r) && isRoleActiveOn(r, today)
  );
  return role ? { id: role.id ?? null, thay: role.delegatedBy as string, donVi: unitId } : undefined;
};

/** Ủy quyền đang có hiệu lực mà người này nhận (để hiện dải báo). */
export const activeDelegationsOf = (actor: XuongActor | null, today: string = getXuongToday()): XuongRoleAssignment[] =>
  actor?.roles.filter((r) => r.role === "unit_head" && isDelegated(r) && isRoleActiveOn(r, today)) ?? [];

const dayNumber = (iso: string): number => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);

/** Số ngày tính cả hai đầu. */
export const delegationDays = (from: string, to: string): number => dayNumber(to) - dayNumber(from) + 1;

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface ExistingDelegation {
  readonly id: string;
  readonly employeeId: string;
  readonly validFrom: string;
  readonly validTo: string | null;
}

export interface DelegationInput {
  readonly actorId: string;
  readonly unitId: string;
  readonly employeeId: string;
  /** Đơn vị hiện tại của người được ủy quyền (null = không tìm thấy / đã nghỉ). */
  readonly employeeUnitId: string | null;
  /** Người được chọn đã là Đội/Tổ trưởng chính thức của đơn vị. */
  readonly employeeIsOfficialHead: boolean;
  readonly validFrom: string;
  readonly validTo: string;
  /** Các ủy quyền khác của đơn vị (chưa hết hạn). */
  readonly existing: readonly ExistingDelegation[];
  readonly today: string;
}

/** Kiểm một lần ủy quyền mới; trả câu báo lỗi tiếng Việt hoặc null nếu hợp lệ. */
export const validateDelegation = (input: DelegationInput): string | null => {
  const { validFrom, validTo, today } = input;
  if (!input.employeeId) return "Chọn người được ủy quyền.";
  if (input.employeeId === input.actorId) return "Không tự ủy quyền cho mình.";
  if (input.employeeUnitId !== input.unitId) return "Chỉ ủy quyền cho thành viên trong đơn vị.";
  if (input.employeeIsOfficialHead) return "Người này đã có quyền Đội/Tổ trưởng.";
  if (!ISO_RE.test(validFrom) || !ISO_RE.test(validTo) || Number.isNaN(dayNumber(validFrom)) || Number.isNaN(dayNumber(validTo))) {
    return "Ngày không hợp lệ (yyyy-mm-dd).";
  }
  if (validFrom < today) return "Ngày bắt đầu không được trước hôm nay.";
  if (validTo < validFrom) return "Ngày kết thúc phải từ ngày bắt đầu trở đi.";
  if (delegationDays(validFrom, validTo) > DELEGATION_MAX_DAYS) return `Mỗi lần ủy quyền tối đa ${DELEGATION_MAX_DAYS} ngày.`;
  const overlap = input.existing.find(
    (item) => item.validFrom <= validTo && (item.validTo === null || item.validTo >= validFrom)
  );
  if (overlap) return "Đơn vị đã có người được ủy quyền trong khoảng ngày này. Thu hồi lần trước rồi tạo lại.";
  return null;
};

export type DelegationState = "upcoming" | "active" | "ended";

export const delegationState = (row: Pick<ExistingDelegation, "validFrom" | "validTo">, today: string): DelegationState =>
  row.validFrom > today ? "upcoming" : row.validTo !== null && row.validTo < today ? "ended" : "active";

/**
 * Thu hồi: chưa bắt đầu → xóa dòng (nhật ký vẫn giữ); đang hiệu lực → hết quyền từ hôm sau (valid_to = hôm nay).
 */
export const revokePlan = (
  row: Pick<ExistingDelegation, "validFrom" | "validTo">,
  today: string
): { readonly kind: "delete" } | { readonly kind: "end"; readonly validTo: string } | { readonly kind: "ended" } => {
  const state = delegationState(row, today);
  if (state === "ended") return { kind: "ended" };
  if (state === "upcoming") return { kind: "delete" };
  return { kind: "end", validTo: today };
};

/** Đọc nhãn "thay mặt" từ new_value của một dòng nhật ký. */
export const readDelegationTag = (value: unknown): DelegationTag | null => {
  if (!value || typeof value !== "object") return null;
  const tag = (value as { uyQuyen?: unknown }).uyQuyen;
  if (!tag || typeof tag !== "object") return null;
  const thay = (tag as { thay?: unknown }).thay;
  return typeof thay === "string" && thay
    ? { id: ((tag as { id?: unknown }).id as string | null) ?? null, thay, donVi: String((tag as { donVi?: unknown }).donVi ?? "") }
    : null;
};

/** Tên người làm, kèm "(thay X)" nếu làm theo ủy quyền. */
export const auditActorLabel = (
  actorName: string,
  newValue: unknown,
  nameOf: (employeeId: string) => string | undefined
): string => {
  const tag = readDelegationTag(newValue);
  return tag ? `${actorName} (thay ${nameOf(tag.thay) ?? tag.thay})` : actorName;
};

// ---------- Dữ liệu trang Ủy quyền (API thật và Chế độ Test dùng chung) ----------

export interface DelegationRowView {
  readonly id: string;
  readonly unitId: string;
  readonly employeeId: string;
  readonly employeeName: string;
  readonly validFrom: string;
  readonly validTo: string | null;
  readonly delegatedBy: string;
  readonly delegatedByName: string;
  readonly note: string | null;
  readonly state: DelegationState;
  readonly canRevoke: boolean;
}

export interface DelegationUnitView {
  readonly id: string;
  readonly name: string;
  /** "Đội trưởng" / "Tổ trưởng TC". */
  readonly headTitle: string;
  readonly members: readonly { readonly id: string; readonly fullName: string; readonly title: string }[];
  readonly delegations: readonly DelegationRowView[];
}

export interface DelegationResponse {
  readonly ok: true;
  readonly today: string;
  readonly maxDays: number;
  /** Đơn vị người này tạo/thu hồi ủy quyền được. */
  readonly units: readonly DelegationUnitView[];
  /** Ủy quyền người này đang nhận hoặc sắp nhận. */
  readonly mine: readonly DelegationRowView[];
}

export interface DelegationSourceRow {
  readonly id: string;
  readonly employee_id: string;
  readonly scope_unit_id: string | null;
  readonly valid_from: string;
  readonly valid_to: string | null;
  readonly delegated_by: string | null;
  readonly note: string | null;
}

/** Hiện ủy quyền đã hết hạn trong bao nhiêu ngày gần đây. */
const ENDED_VISIBLE_DAYS = 30;

const addDays = (iso: string, days: number): string =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export const buildDelegationView = (input: {
  readonly actor: XuongActor;
  readonly today: string;
  readonly units: readonly { readonly id: string; readonly name: string }[];
  readonly members: readonly { readonly id: string; readonly fullName: string; readonly title: string; readonly unitId: string | null }[];
  /** Dòng unit_head có delegated_by (ủy quyền). */
  readonly rows: readonly DelegationSourceRow[];
  /** Đội/Tổ trưởng chính thức theo đơn vị (để loại khỏi danh sách chọn). */
  readonly officialHeads: ReadonlyMap<string, readonly string[]>;
  readonly nameOf: (employeeId: string) => string | undefined;
  readonly headTitleOf: (unitId: string) => string;
}): DelegationResponse => {
  const { actor, today } = input;
  const since = addDays(today, -ENDED_VISIBLE_DAYS);
  const toView = (row: DelegationSourceRow): DelegationRowView => {
    const unitId = row.scope_unit_id ?? "";
    const state = delegationState({ validFrom: row.valid_from, validTo: row.valid_to }, today);
    return {
      id: row.id,
      unitId,
      employeeId: row.employee_id,
      employeeName: input.nameOf(row.employee_id) ?? row.employee_id,
      validFrom: row.valid_from,
      validTo: row.valid_to,
      delegatedBy: row.delegated_by ?? "",
      delegatedByName: row.delegated_by ? input.nameOf(row.delegated_by) ?? row.delegated_by : "",
      note: row.note,
      state,
      canRevoke: state !== "ended" && canManageDelegation(actor, unitId, today)
    };
  };
  const visible = input.rows
    .filter((row) => row.delegated_by && row.scope_unit_id && (row.valid_to === null || row.valid_to >= since))
    .sort((a, b) => b.valid_from.localeCompare(a.valid_from));
  const manageable = new Set(delegationUnitsFor(actor, today));
  const units = input.units
    .filter((unit) => manageable.has(unit.id))
    .map((unit) => {
      const heads = new Set(input.officialHeads.get(unit.id) ?? []);
      return {
        id: unit.id,
        name: unit.name,
        headTitle: input.headTitleOf(unit.id),
        members: input.members
          .filter((m) => m.unitId === unit.id && !heads.has(m.id) && m.id !== actor.employeeId)
          .map((m) => ({ id: m.id, fullName: m.fullName, title: m.title })),
        delegations: visible.filter((row) => row.scope_unit_id === unit.id).map(toView)
      };
    });
  const mine = visible
    .filter((row) => row.employee_id === actor.employeeId)
    .map(toView)
    .filter((row) => row.state !== "ended");
  return { ok: true, today, maxDays: DELEGATION_MAX_DAYS, units, mine };
};

export const delegationNotice = (input: {
  readonly kind: "granted" | "revoked";
  readonly headTitle: string;
  readonly unitName: string;
  readonly delegatorName: string;
  readonly employeeName: string;
  readonly validFrom: string;
  readonly validTo: string | null;
}): { readonly title: string; readonly message: string; readonly href: string; readonly eventType: string } => {
  const fmt = (iso: string | null): string => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
  const range = `${fmt(input.validFrom)}${input.validTo ? ` – ${fmt(input.validTo)}` : ""}`;
  return input.kind === "granted"
    ? {
        title: `Ủy quyền ${input.headTitle} ${input.unitName}`,
        message: `${input.delegatorName} ủy quyền ${input.headTitle} cho ${input.employeeName} (${range}). Mọi thao tác được ghi nhật ký.`,
        href: "/xuong/uy-quyen",
        eventType: "xuong_delegation_granted"
      }
    : {
        title: `Thu hồi ủy quyền ${input.headTitle} ${input.unitName}`,
        message: `${input.delegatorName} thu hồi ủy quyền của ${input.employeeName}.`,
        href: "/xuong/uy-quyen",
        eventType: "xuong_delegation_revoked"
      };
};
