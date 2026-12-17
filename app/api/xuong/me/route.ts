import { NextResponse } from "next/server";
import { getXuongContext } from "@/lib/xuong/actor";
import {
  xuongRoleLabel,
  canXuong,
  getXuongScopeLabel,
  getXuongToday,
  hasXuongRole,
  isXuongViewer
} from "@/lib/xuong/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Người đang dùng Cổng Xưởng: tên, đơn vị, vai trò còn hiệu lực, phạm vi. */
export const GET = async (request: Request): Promise<NextResponse> => {
  const context = await getXuongContext(request);
  if (!context.ok) {
    return NextResponse.json({ ok: false, error: context.error }, { status: context.status });
  }
  const { actor, supabase } = context;
  const today = getXuongToday();
  const activeRoles = actor.roles.filter(
    (item) => item.validFrom <= today && (item.validTo === null || item.validTo >= today)
  );
  // Người được ủy quyền: tên người đã ủy quyền để hiện dải báo "Đang thay ...".
  const delegatorIds = [...new Set(activeRoles.map((item) => item.delegatedBy).filter((id): id is string => Boolean(id)))];
  const delegatorNames = new Map<string, string>();
  if (delegatorIds.length) {
    const { data } = await supabase.from("core_employees").select("id, full_name").in("id", delegatorIds);
    for (const row of (data ?? []) as { id: string; full_name: string }[]) delegatorNames.set(row.id, row.full_name);
  }

  return NextResponse.json({
    ok: true,
    actor: {
      employeeId: actor.employeeId,
      fullName: actor.fullName,
      title: actor.title,
      unitId: actor.unitId,
      unitName: actor.unitName,
      roles: activeRoles.map((item) => ({
        role: item.role,
        label: xuongRoleLabel(item.role, item.scopeUnitId, item.scopeCrew),
        scopeUnitId: item.scopeUnitId,
        scopeCrew: item.scopeCrew ?? null,
        validTo: item.validTo,
        delegatedBy: item.delegatedBy ?? null,
        delegatedByName: item.delegatedBy ? delegatorNames.get(item.delegatedBy) ?? item.delegatedBy : null
      }))
    },
    scopeLabel: getXuongScopeLabel(actor, today),
    access: {
      viewAllUnits: isXuongViewer(actor, today),
      configAdmin: hasXuongRole(actor, "admin", null, today),
      auditView: canXuong(actor, "audit.view", { unitId: actor.unitId, today })
    }
  });
};
