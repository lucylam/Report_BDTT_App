import { getXuongContext } from "@/lib/xuong/actor";
import { getXuongToday } from "@/lib/xuong/permissions";
import { FiWriteError } from "./writePlan";
import { fiRegistrationPeriod } from "./dashboard";

const roles = ["staff", "team_account", "fi_coordinator", "workshop_leader", "fi_admin"];

export async function fiContext(request: Request) {
  const ctx = await getXuongContext(request);
  if (!ctx.ok) throw new FiWriteError(ctx.status, ctx.error);
  const [module, membership] = await Promise.all([
    ctx.supabase.from("app_modules").select("is_active").eq("key", "fi").maybeSingle(),
    ctx.supabase
      .from("app_module_memberships")
      .select("role")
      .eq("module_key", "fi")
      .eq("profile_id", ctx.actor.profileId)
      .eq("is_active", true)
      .maybeSingle()
  ]);
  checkFiDb(module.error || membership.error);
  if (!module.data?.is_active || !roles.includes(membership.data?.role))
    throw new FiWriteError(403, "Tài khoản chưa được mở quyền FI.");
  return { supabase: ctx.supabase, actor: ctx.actor, role: String(membership.data!.role) };
}

export type FiContext = Awaited<ReturnType<typeof fiContext>>;

export function checkFiDb(error: { code?: string; message: string } | null) {
  if (!error) return;
  if (error.message.includes("FI_LOCKED")) throw new FiWriteError(409, "Kỳ đã khóa.");
  if (error.code === "42501") throw new FiWriteError(403, "Bạn chưa có quyền thực hiện thao tác này.");
  if (error.code === "P0002") throw new FiWriteError(404, "Không tìm thấy sáng kiến hoặc ảnh.");
  if (error.code === "22023") throw new FiWriteError(400, "Dữ liệu hoặc kỳ FI không hợp lệ.");
  if (["40001", "P0001", "23505"].includes(error.code ?? ""))
    throw new FiWriteError(409, "Dữ liệu đã thay đổi hoặc kỳ chưa đủ điều kiện. Hãy tải lại.");
  throw new FiWriteError(500, "Không đọc hoặc ghi được dữ liệu FI.");
}

export async function fiItem(ctx: FiContext, id: string) {
  const result = await ctx.supabase.from("fi_sk").select("*").eq("id", id).maybeSingle();
  checkFiDb(result.error);
  const item = result.data;
  if (
    !item ||
    (item.status === "draft" &&
      item.created_by !== ctx.actor.employeeId &&
      item.author_employee_id !== ctx.actor.employeeId)
  )
    throw new FiWriteError(404, "Không tìm thấy sáng kiến.");
  return item;
}

export async function fiOverview(ctx: FiContext, year: number) {
  const { supabase, actor } = ctx;
  const items = [];
  const size = 500;
  for (let start = 0; ; start += size) {
    const result = await supabase
      .from("fi_sk")
      .select(
        "id,sk_code,title,status,revision,org_unit_id,author_employee_id,author_name,created_by,created_at,completion_plan,completed_at,execution_status,consider_for_khmt,khmt_month,khmt_year,registration_month:status_history->0->comments->>registration_month,registration_year:status_history->0->comments->>registration_year"
      )
      .or(`status.neq.draft,created_by.eq.${actor.employeeId},author_employee_id.eq.${actor.employeeId}`)
      .order("created_at", { ascending: false })
      .order("id")
      .range(start, start + size - 1);
    checkFiDb(result.error);
    for (const row of result.data ?? []) {
      const period = fiRegistrationPeriod({
        ...row,
        registration_month: Number(row.registration_month),
        registration_year: Number(row.registration_year)
      });
      items.push({ ...row, registration_month: period.month, registration_year: period.year });
    }
    if ((result.data?.length ?? 0) < size) break;
  }
  const today = getXuongToday();
  const [ratings, allocations, guards, authors, members] = await Promise.all([
    supabase.from("fi_team_month_assessments").select("org_unit_id,year,month,assessment").eq("year", year),
    supabase
      .from("fi_monthly_allocations")
      .select("org_unit_id,year,month,assessment,status,required_count")
      .eq("year", year),
    supabase.from("fi_period_guards").select("org_unit_id,year,month,is_locked,revision").eq("year", year),
    supabase
      .from("core_employees")
      .select("id,full_name,auth_user_id,core_employee_assignments!core_employee_assignments_employee_id_fkey(org_unit_id,valid_from,valid_to)")
      .eq("active", true)
      .order("full_name"),
    supabase
      .from("app_module_memberships")
      .select("profile_id,role")
      .eq("module_key", "fi")
      .eq("is_active", true)
      .in("role", ["staff", "team_account", "fi_coordinator", "fi_admin"])
  ]);
  for (const r of [ratings, allocations, guards, authors, members]) checkFiDb(r.error);
  const eligible = new Set(
    members.data
      ?.filter((m) => m.role !== "fi_admin" || m.profile_id === actor.profileId)
      .map((m) => m.profile_id)
  );
  return {
    items,
    assessments: ratings.data ?? [],
    allocations: allocations.data ?? [],
    guards: guards.data ?? [],
    role: ctx.role,
    employee_id: actor.employeeId,
    org_unit_id: actor.unitId,
    authors:
      ctx.role === "workshop_leader"
        ? []
        : (authors.data ?? [])
            .filter((a) => eligible.has(a.auth_user_id))
            .flatMap((a) => {
              const unit = a.core_employee_assignments
                .filter((r) => r.valid_from <= today && (!r.valid_to || r.valid_to >= today))
                .sort((x, y) => y.valid_from.localeCompare(x.valid_from))[0];
              return unit ? [{ id: a.id, full_name: a.full_name, org_unit_id: unit.org_unit_id }] : [];
            })
  };
}

export async function fiDetail(ctx: FiContext, id: string) {
  const item = await fiItem(ctx, id);
  const imgs = await ctx.supabase
    .from("fi_sk_images")
    .select("id,file_name,file_size,stage,storage_path,uploaded_by")
    .eq("sk_id", id)
    .order("uploaded_at");
  checkFiDb(imgs.error);
  const images = imgs.data ?? [];
  if (images.some((i) => !i.storage_path.startsWith("sk/" + id + "/")))
    throw new FiWriteError(500, "Đường dẫn ảnh không khớp sáng kiến.");
  const pictures = images.filter((i) => i.stage !== "document");
  const signed = pictures.length
    ? await ctx.supabase.storage.from("fi-images").createSignedUrls(
        pictures.map((i) => i.storage_path),
        300
      )
    : null;
  checkFiDb(signed?.error ?? null);
  const urls = new Map(pictures.map((p, n) => [p.id, signed?.data?.[n]?.signedUrl ?? null]));
  // Tài liệu: link tải về giữ tên tệp gốc.
  for (const doc of images.filter((i) => i.stage === "document")) {
    const link = await ctx.supabase.storage
      .from("fi-images")
      .createSignedUrl(doc.storage_path, 300, { download: doc.file_name });
    checkFiDb(link.error);
    urls.set(doc.id, link.data?.signedUrl ?? null);
  }
  const audit = ["fi_admin", "fi_coordinator"].includes(ctx.role)
    ? await ctx.supabase
        .from("fi_legacy_audit")
        .select("id,action,actor,created_at")
        .eq("entity_id", id)
        .order("created_at", { ascending: false })
    : null;
  checkFiDb(audit?.error ?? null);
  const events: Record<string, unknown>[] = Array.isArray(item.status_history) ? item.status_history : [];
  const actors = [
    ...new Set([...events.map((e) => String(e.changed_by)), ...(audit?.data ?? []).map((a) => a.actor)])
  ].filter((a) => /^[\w.-]{1,80}$/.test(a));
  const names = new Map<string, string>();
  if (actors.length) {
    const [legacy, employees] = await Promise.all([
      ctx.supabase.from("profiles").select("username,full_name").in("username", actors),
      ctx.supabase.from("core_employees").select("id,full_name").in("id", actors)
    ]);
    checkFiDb(legacy.error || employees.error);
    legacy.data?.forEach((p) => names.set(p.username, p.full_name));
    employees.data?.forEach((e) => names.set(e.id, e.full_name));
  }
  const period = fiRegistrationPeriod(item);
  return {
    item: {
      ...item,
      registration_month: period.month,
      registration_year: period.year,
      status_history: events.map((e) => ({ ...e, changed_by_name: names.get(String(e.changed_by)) }))
    },
    images: images.map((i) => ({
      id: i.id,
      file_name: i.file_name,
      stage: i.stage,
      file_size: i.file_size,
      uploaded_by: i.uploaded_by,
      signed_url: urls.get(i.id) ?? null
    })),
    audit: (audit?.data ?? []).map((a) => ({ ...a, actor_name: names.get(a.actor) }))
  };
}
