import { NextResponse } from "next/server";
import { getXuongContext } from "@/lib/xuong/actor";
import { buildPersonnelView, type DbPersonnelRows } from "@/lib/xuong/personnel";
import { getXuongToday } from "@/lib/xuong/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Danh sách nhân sự theo đơn vị, lọc theo phạm vi người xem (chỉ đọc). */
export const GET = async (request: Request): Promise<NextResponse> => {
  const context = await getXuongContext(request);
  if (!context.ok) {
    return NextResponse.json({ ok: false, error: context.error }, { status: context.status });
  }
  const { supabase, actor } = context;

  const [units, employees, assignments, roles] = await Promise.all([
    supabase
      .from("core_org_units")
      .select("id, name, short_name, kind, parent_id, sort")
      .eq("active", true)
      .order("sort"),
    supabase
      .from("core_employees")
      .select("id, full_name, title, work_mode, auth_user_id")
      .eq("active", true),
    supabase
      .from("core_employee_assignments")
      .select("employee_id, org_unit_id, crew, valid_from, valid_to"),
    supabase
      .from("core_role_assignments")
      // "*": có scope_crew khi DB đã chạy migration Tổ trưởng kíp, chưa có thì vẫn đọc được.
      .select("*")
  ]);
  const failed = [units, employees, assignments, roles].find((result) => result.error);
  if (failed?.error) {
    return NextResponse.json({ ok: false, error: failed.error.message }, { status: 500 });
  }

  const view = buildPersonnelView(
    {
      units: units.data ?? [],
      employees: employees.data ?? [],
      assignments: assignments.data ?? [],
      roles: roles.data ?? []
    } as DbPersonnelRows,
    actor,
    getXuongToday()
  );
  return NextResponse.json({ ok: true, ...view });
};
