/**
 * Ủy quyền trong Chế độ Test: lưu localStorage, không đụng Supabase.
 * Vai đang thử nhận thêm vai trò unit_head có thời hạn khi có ủy quyền còn hiệu lực.
 */
import {
  buildDelegationView,
  canManageDelegation,
  delegationNotice,
  isRoleActiveOn,
  revokePlan,
  validateDelegation,
  type DelegationSourceRow
} from "@/lib/xuong/delegation";
import { getXuongToday, unitHeadTitle } from "@/lib/xuong/permissions";
import { ALL_TEST_PERSONAS, SEED_PERSONNEL_ROWS } from "@/lib/xuong/testPersonas";
import { pushTestNotification } from "@/lib/xuong/testNotifyStore";
import type { XuongActor } from "@/lib/xuong/types";

export const TEST_DELEGATION_KEY = "xuong_test_delegations_v1";

const load = (): DelegationSourceRow[] => {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TEST_DELEGATION_KEY);
    return raw ? (JSON.parse(raw) as DelegationSourceRow[]) : [];
  } catch {
    return [];
  }
};

const save = (rows: readonly DelegationSourceRow[]): void => {
  if (typeof window !== "undefined") window.localStorage.setItem(TEST_DELEGATION_KEY, JSON.stringify(rows));
};

export const resetTestDelegations = (): void => {
  if (typeof window !== "undefined") window.localStorage.removeItem(TEST_DELEGATION_KEY);
};

/** Thêm vai trò ủy quyền (đã lưu) vào người đang đóng vai. */
export const withTestDelegations = (actor: XuongActor): XuongActor => {
  const extra = load()
    .filter((row) => row.employee_id === actor.employeeId && row.scope_unit_id)
    .map((row) => ({
      role: "unit_head" as const,
      scopeUnitId: row.scope_unit_id,
      validFrom: row.valid_from,
      validTo: row.valid_to,
      id: row.id,
      delegatedBy: row.delegated_by
    }));
  return extra.length ? { ...actor, roles: [...actor.roles, ...extra] } : actor;
};

const NAME_BY_ID = new Map(ALL_TEST_PERSONAS.map((p) => [p.actor.employeeId, p.actor.fullName]));
export const testEmployeeName = (id: string): string | undefined => NAME_BY_ID.get(id);

const officialHeads = (today: string): Map<string, string[]> => {
  const map = new Map<string, string[]>();
  for (const row of SEED_PERSONNEL_ROWS.roles) {
    if (row.role !== "unit_head" || !row.scope_unit_id) continue;
    if (!isRoleActiveOn({ validFrom: row.valid_from, validTo: row.valid_to }, today)) continue;
    map.set(row.scope_unit_id, [...(map.get(row.scope_unit_id) ?? []), row.employee_id]);
  }
  return map;
};

const members = () =>
  SEED_PERSONNEL_ROWS.employees
    .map((e) => ({
      id: e.id,
      fullName: e.full_name,
      title: e.title,
      unitId: SEED_PERSONNEL_ROWS.assignments.find((a) => a.employee_id === e.id)?.org_unit_id ?? null
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "vi"));

const view = (actor: XuongActor, today: string) =>
  buildDelegationView({
    actor,
    today,
    units: SEED_PERSONNEL_ROWS.units.map((u) => ({ id: u.id, name: u.name })),
    members: members(),
    rows: load(),
    officialHeads: officialHeads(today),
    nameOf: testEmployeeName,
    headTitleOf: unitHeadTitle
  });

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const handleTestDelegationRequest = (
  method: string,
  readBody: <T>() => T,
  actor: XuongActor
): Response => {
  const today = getXuongToday();
  if (method === "GET") return json(view(actor, today));

  if (method === "POST") {
    const body = readBody<{ unitId?: string; employeeId?: string; validFrom?: string; validTo?: string; note?: string }>();
    const unitId = String(body.unitId ?? "");
    const employeeId = String(body.employeeId ?? "");
    const validFrom = String(body.validFrom ?? "");
    const validTo = String(body.validTo ?? "");
    if (!canManageDelegation(actor, unitId, today)) {
      return json({ ok: false, error: `Chỉ ${unitHeadTitle(unitId)} chính thức, Quản đốc hoặc quản trị được ủy quyền.` }, 403);
    }
    const rows = load();
    const error = validateDelegation({
      actorId: actor.employeeId,
      unitId,
      employeeId,
      employeeUnitId: members().find((m) => m.id === employeeId)?.unitId ?? null,
      employeeIsOfficialHead: (officialHeads(today).get(unitId) ?? []).includes(employeeId),
      validFrom,
      validTo,
      existing: rows
        .filter((r) => r.scope_unit_id === unitId)
        .map((r) => ({ id: r.id, employeeId: r.employee_id, validFrom: r.valid_from, validTo: r.valid_to })),
      today
    });
    if (error) return json({ ok: false, error }, 400);
    const id = `test-uq-${Date.now()}`;
    save([
      ...rows,
      {
        id,
        employee_id: employeeId,
        scope_unit_id: unitId,
        valid_from: validFrom,
        valid_to: validTo,
        delegated_by: actor.employeeId,
        note: String(body.note ?? "").trim() || null
      }
    ]);
    pushTestNotification({
      employeeIds: [employeeId, ...(officialHeads(today).get(unitId) ?? [])],
      roles: [{ role: "manager" }],
      excludeId: actor.employeeId,
      notice: delegationNotice({
        kind: "granted",
        headTitle: unitHeadTitle(unitId),
        unitName: SEED_PERSONNEL_ROWS.units.find((u) => u.id === unitId)?.name ?? unitId,
        delegatorName: actor.fullName,
        employeeName: testEmployeeName(employeeId) ?? employeeId,
        validFrom,
        validTo
      })
    });
    return json({ ...view(actor, today), id });
  }

  if (method === "DELETE") {
    const body = readBody<{ id?: string }>();
    const rows = load();
    const row = rows.find((r) => r.id === body.id);
    if (!row || !row.scope_unit_id) return json({ ok: false, error: "Không tìm thấy ủy quyền này." }, 404);
    if (!canManageDelegation(actor, row.scope_unit_id, today)) {
      return json({ ok: false, error: "Bạn không thu hồi được ủy quyền của đơn vị này." }, 403);
    }
    const plan = revokePlan({ validFrom: row.valid_from, validTo: row.valid_to }, today);
    if (plan.kind === "ended") return json({ ok: false, error: "Ủy quyền này đã hết hạn." }, 409);
    save(plan.kind === "delete" ? rows.filter((r) => r.id !== row.id) : rows.map((r) => (r.id === row.id ? { ...r, valid_to: plan.validTo } : r)));
    pushTestNotification({
      employeeIds: [row.employee_id],
      excludeId: actor.employeeId,
      notice: delegationNotice({
        kind: "revoked",
        headTitle: unitHeadTitle(row.scope_unit_id),
        unitName: SEED_PERSONNEL_ROWS.units.find((u) => u.id === row.scope_unit_id)?.name ?? row.scope_unit_id,
        delegatorName: actor.fullName,
        employeeName: testEmployeeName(row.employee_id) ?? row.employee_id,
        validFrom: row.valid_from,
        validTo: row.valid_to
      })
    });
    return json(view(actor, today));
  }
  return json({ ok: false, error: "Không hỗ trợ." }, 405);
};
