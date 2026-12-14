/**
 * Giả lập cục bộ (localStorage) cho module Kế hoạch nghỉ phép (/api/xuong/nghi-phep/bang*) trong Chế độ Test.
 * Lần đầu mở 1 đơn vị/tháng: đọc dữ liệu thật (chỉ đọc GET) làm gốc vào localStorage, sau đó mọi thao tác
 * sửa ô, xác nhận, duyệt cấp 1/2, trả lại, mở lại đều chạy bằng logic thật và lưu cục bộ — không ghi lên Supabase.
 */
import { isValidLeaveCell, parseLeaveInput } from "@/lib/xuong/leave/codes";
import type { LeaveApprovalResponse, LeaveApprovalUnitView, LeavePlanResponse, LeaveRowSaved } from "@/lib/xuong/leave/view";
import { applyCellChanges, canEditLeaveRow, canRequestLeaveChange, checkPlanAction, NVX_UNIT, type LeavePlanAction } from "@/lib/xuong/leave/workflow";
import { canXuong, getViewableUnitIds, getXuongToday, isXuongManager } from "@/lib/xuong/permissions";
import type { XuongActor } from "@/lib/xuong/types";

export const TEST_LEAVE_DB_KEY = "xuong_test_leave_v1";

type LeaveCache = Record<string, LeavePlanResponse>;

const loadLeaveCache = (): LeaveCache => {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(TEST_LEAVE_DB_KEY);
    if (raw) return JSON.parse(raw) as LeaveCache;
  } catch {
    // ignore corrupt cache
  }
  return {};
};

const saveLeaveCache = (cache: LeaveCache): void => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TEST_LEAVE_DB_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota error
  }
};

export const resetTestLeaveCache = (): void => {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TEST_LEAVE_DB_KEY);
};

const jsonRes = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Tính lại units, permissions, me, canEdit/canRequestChange của LeavePlanResponse theo vai trò đóng vai. */
const applyActorToPlanResponse = (base: LeavePlanResponse, actor: XuongActor, today: string): LeavePlanResponse => {
  const allowedIds = getViewableUnitIds(
    actor,
    base.units.map((u) => u.id),
    today
  );
  const units = base.units.filter((u) => allowedIds.includes(u.id));
  const unit = base.unit;
  const planRef = base.plan ? { unitId: unit.id, status: base.plan.status } : null;
  const viewAudit =
    Boolean(base.plan) && (isXuongManager(actor, today) || canXuong(actor, "plan.decideChange", { unitId: unit.id, today }));

  return {
    ...base,
    units,
    me: { employeeId: actor.employeeId, fullName: actor.fullName },
    permissions: {
      editUnit: canXuong(actor, "plan.editUnit", { unitId: unit.id, today }),
      approveL1: unit.id !== NVX_UNIT && canXuong(actor, "plan.approveL1", { unitId: unit.id, today }),
      approveL2: canXuong(actor, "plan.approveL2", { unitId: unit.id, today }),
      returnPlan: isXuongManager(actor, today),
      reopen: isXuongManager(actor, today),
      exportAnnex: canXuong(actor, "annex.export", { unitId: unit.id, today }),
      viewAudit,
      decideChange: canXuong(actor, "plan.decideChange", { unitId: unit.id, today })
    },
    rows: base.rows.map((r) => ({
      ...r,
      canEdit: planRef ? canEditLeaveRow(actor, planRef, r.person.id, today) : false,
      canRequestChange: planRef ? canRequestLeaveChange(actor, planRef, r.person.id, today) : false
    }))
  };
};

export const handleTestLeaveRequest = async (
  url: URL,
  method: string,
  init: RequestInit | undefined,
  actor: XuongActor,
  nativeFetch: typeof window.fetch
): Promise<Response | null> => {
  const path = url.pathname;
  const today = getXuongToday();

  // 0. GET /api/xuong/nghi-phep/duyet (màn Duyệt cho Trưởng đơn vị & Quản đốc)
  if (path === "/api/xuong/nghi-phep/duyet" && method === "GET") {
    const month = url.searchParams.get("thang") ?? today.slice(0, 7);
    const manager = isXuongManager(actor, today);
    const allUnits = [
      { id: "tbch", name: "Đội TB Chấp hành", shortName: "TBCH" },
      { id: "tbhtdk", name: "Đội TB Hệ thống điều khiển", shortName: "TBHTĐK" },
      { id: "tbdl", name: "Đội TB Đo lường", shortName: "TBĐL" },
      { id: "tructa", name: "Tổ Trực ca điều khiển", shortName: "TCĐK" },
      { id: "nvx", name: "Nhân viên Xưởng", shortName: "XĐK" }
    ];
    const units = allUnits.filter((u) => manager || canXuong(actor, "plan.decideChange", { unitId: u.id, today }));
    if (!units.length) return jsonRes({ ok: false, error: "Chỉ trưởng đơn vị và Quản đốc dùng màn Duyệt." }, 403);

    const cache = loadLeaveCache();
    const result: LeaveApprovalUnitView[] = [];
    for (const u of units) {
      const key = `${u.id}|${month}`;
      let cached = cache[key];
      if (!cached) {
        const realRes = await nativeFetch(`/api/xuong/nghi-phep/bang?donVi=${encodeURIComponent(u.id)}&thang=${encodeURIComponent(month)}`, {
          cache: "no-store"
        });
        if (realRes.ok) {
          cached = (await realRes.json()) as LeavePlanResponse;
          cache[key] = cached;
          saveLeaveCache(cache);
        }
      }
      result.push({
        unit: cached?.unit ?? { ...u, kind: "team" },
        planId: cached?.plan?.id ?? null,
        status: cached?.plan?.status ?? null,
        confirmed: cached ? cached.rows.filter((r) => Boolean(r.confirmedAt)).length : 0,
        total: cached ? cached.rows.length : 0,
        errors: 0,
        warnings: 0,
        l1ByName: cached?.plan?.l1ByName ?? null,
        l1At: cached?.plan?.l1At ?? null,
        qdByName: cached?.plan?.qdByName ?? null,
        qdAt: cached?.plan?.qdAt ?? null,
        returnReason: cached?.plan?.returnReason ?? null
      });
    }
    const body: LeaveApprovalResponse = { ok: true, month, units: result, changeRequests: [], isManager: manager };
    return jsonRes(body);
  }

  // 1. GET /api/xuong/nghi-phep/bang
  if (path === "/api/xuong/nghi-phep/bang" && method === "GET") {
    const month = url.searchParams.get("thang") ?? today.slice(0, 7);
    const wanted = url.searchParams.get("donVi");
    const allUnitIds = ["tbch", "tbhtdk", "tbdl", "tructa", "nvx"];
    const viewable = getViewableUnitIds(actor, allUnitIds, today);
    if (!viewable.length) return jsonRes({ ok: false, error: "Bạn không có quyền xem bảng kế hoạch nghỉ phép." }, 403);
    const unitId =
      wanted && viewable.includes(wanted)
        ? wanted
        : !wanted
          ? (viewable.includes(actor.unitId ?? "") ? (actor.unitId as string) : viewable[0])
          : null;
    if (!unitId) return jsonRes({ ok: false, error: "Bạn không xem được bảng của đơn vị này." }, 403);

    const key = `${unitId}|${month}`;
    const cache = loadLeaveCache();
    let cached = cache[key];
    if (!cached) {
      const realUrl = `/api/xuong/nghi-phep/bang?donVi=${encodeURIComponent(unitId)}&thang=${encodeURIComponent(month)}`;
      const realRes = await nativeFetch(realUrl, { cache: "no-store" });
      if (!realRes.ok) return realRes;
      cached = (await realRes.json()) as LeavePlanResponse;
      cache[key] = cached;
      saveLeaveCache(cache);
    }
    return jsonRes(applyActorToPlanResponse(cached, actor, today));
  }

  // 2. PATCH /api/xuong/nghi-phep/bang (lưu ô & ghi chú cục bộ)
  if (path === "/api/xuong/nghi-phep/bang" && method === "PATCH") {
    const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
      planId?: string;
      changes?: { employeeId: string; day: number; value: string }[];
      notes?: { employeeId: string; note: string }[];
    };
    const cache = loadLeaveCache();
    const hitKey = Object.keys(cache).find((k) => cache[k]?.plan?.id === body.planId);
    if (!hitKey) return jsonRes({ ok: false, error: "Không tìm thấy bảng kế hoạch trong bộ nhớ test." }, 404);
    const planResp = cache[hitKey];
    if (!planResp.plan) return jsonRes({ ok: false, error: "Bảng chưa được tạo." }, 404);
    const planRef = { unitId: planResp.unit.id, status: planResp.plan.status };

    const byEmp = new Map<string, { day: number; value: string }[]>();
    for (const raw of body.changes ?? []) {
      const parsed = parseLeaveInput(raw.value, planResp.codes);
      if (parsed === null || !isValidLeaveCell(parsed, planResp.codes)) {
        return jsonRes({ ok: false, error: `Không có mã "${raw.value}".` }, 400);
      }
      const list = byEmp.get(raw.employeeId) ?? [];
      list.push({ day: raw.day, value: parsed });
      byEmp.set(raw.employeeId, list);
    }
    const noteByEmp = new Map<string, string>();
    for (const raw of body.notes ?? []) noteByEmp.set(raw.employeeId, String(raw.note ?? "").slice(0, 2000));

    const now = new Date().toISOString();
    const saved: LeaveRowSaved[] = [];
    let skipped = 0;

    const nextRows = planResp.rows.map((row) => {
      const changes = byEmp.get(row.person.id) ?? [];
      const newNote = noteByEmp.get(row.person.id);
      if (!changes.length && newNote === undefined) return row;
      if (!canEditLeaveRow(actor, planRef, row.person.id, today)) {
        skipped += changes.length + (newNote !== undefined ? 1 : 0);
        return row;
      }
      const applied = applyCellChanges(row.cells, changes);
      const note = newNote !== undefined ? newNote : row.note;
      const confirmedAt = row.confirmedAt && row.person.id === actor.employeeId ? null : row.confirmedAt;
      const updated = { ...row, cells: applied.cells, note, confirmedAt, updatedAt: now };
      saved.push({ employeeId: row.person.id, cells: updated.cells, note: updated.note, confirmedAt: updated.confirmedAt, updatedAt: now });
      return updated;
    });

    cache[hitKey] = { ...planResp, rows: nextRows };
    saveLeaveCache(cache);
    return jsonRes({ ok: true, saved, skipped });
  }

  // 3. POST /api/xuong/nghi-phep/bang/hanh-dong (xác nhận, duyệt cấp 1/2, trả lại, mở lại)
  if (path === "/api/xuong/nghi-phep/bang/hanh-dong" && method === "POST") {
    const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
      planId?: string;
      action?: LeavePlanAction;
      reason?: string;
      toTrinhNo?: string;
    };
    if (!body.planId || !body.action) return jsonRes({ ok: false, error: "Thiếu bảng hoặc thao tác." }, 400);
    const cache = loadLeaveCache();
    const hitKey = Object.keys(cache).find((k) => cache[k]?.plan?.id === body.planId);
    if (!hitKey) return jsonRes({ ok: false, error: "Không tìm thấy bảng kế hoạch trong bộ nhớ test." }, 404);
    const planResp = cache[hitKey];
    if (!planResp.plan) return jsonRes({ ok: false, error: "Bảng chưa tồn tại." }, 404);

    const check = checkPlanAction(body.action, {
      actor,
      plan: { unitId: planResp.unit.id, status: planResp.plan.status },
      rowOwnerIds: planResp.rows.map((r) => r.person.id),
      errorCount: 0,
      reason: (body.reason ?? "").trim(),
      today
    });
    if (!check.ok) return jsonRes({ ok: false, error: check.error }, check.status);

    const now = new Date().toISOString();
    let nextPlan = { ...planResp.plan };
    let nextRows = planResp.rows;

    if (body.action === "confirm" || body.action === "unconfirm") {
      nextRows = planResp.rows.map((r) =>
        r.person.id === actor.employeeId ? { ...r, confirmedAt: body.action === "confirm" ? now : null, updatedAt: now } : r
      );
    } else if (body.action === "setToTrinh") {
      nextPlan = { ...nextPlan, toTrinhNo: (body.toTrinhNo ?? "").trim() || null };
    } else {
      nextPlan = {
        ...nextPlan,
        status: check.nextStatus,
        ...(body.action === "approveL1" ? { l1At: now, l1ByName: actor.fullName } : {}),
        ...(body.action === "approveL2" ? { qdAt: now, qdByName: actor.fullName } : {}),
        ...(body.action === "return" ? { returnReason: (body.reason ?? "").trim() } : {})
      };
    }

    cache[hitKey] = { ...planResp, plan: nextPlan, rows: nextRows };
    saveLeaveCache(cache);
    return jsonRes({ ok: true, status: nextPlan.status });
  }

  // Các thao tác ghi khác của nghỉ phép tạm chặn để bảo vệ DB thật
  if (method !== "GET") {
    return jsonRes(
      { ok: false, error: "Thao tác này đang tạm khóa trong Chế độ Test để bảo vệ dữ liệu thật trên Supabase." },
      403
    );
  }
  return null;
};
