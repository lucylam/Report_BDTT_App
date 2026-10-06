import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { parsePersonnelSheet, PERSONNEL_SHEET_NAME } from "@/lib/google/personnelImport";
import { readDataSheetValues } from "@/lib/google/sheets";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { getAuthenticatedDataAdmin, isUuid } from "@/lib/api/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ApplyBody {
  readonly expectedVersion?: number;
  readonly checksum?: string;
}

interface ProfileRow {
  readonly id: string;
  readonly username: string | null;
  readonly employee_code: string | null;
}

const errorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

const checksumOf = (campaignId: string, version: number, values: unknown): string =>
  crypto
    .createHash("sha256")
    .update(JSON.stringify({ campaignId, version, values }))
    .digest("hex");

const loadPreview = async (
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>,
  campaignId: string
) => {
  const [{ data: campaign, error: campaignError }, { data: profiles, error: profileError }, { data: members, error: memberError }] =
    await Promise.all([
      supabase
        .from("bdtt_campaigns")
        .select("id, code, status, version")
        .eq("id", campaignId)
        .maybeSingle(),
      supabase.from("profiles").select("id, username, employee_code"),
      supabase
        .from("bdtt_campaign_members")
        .select("id, employee_code, username, full_name, resource_name, role_code, can_report, is_active, profile_id")
        .eq("campaign_id", campaignId)
    ]);
  const firstError = campaignError || profileError || memberError;
  if (firstError) throw new Error(firstError.message);
  if (!campaign) return { status: 404 as const, error: "Không tìm thấy đợt BDTT." };
  if (!["draft", "correction"].includes(String(campaign.status))) {
    return { status: 409 as const, error: "Chỉ được import nhân sự vào đợt draft hoặc correction." };
  }

  const sheetName = process.env.GOOGLE_SHEETS_PERSONNEL_SHEET_NAME || PERSONNEL_SHEET_NAME;
  const values = await readDataSheetValues("A1:M", { sheetName, allowMissingSheet: true });
  const parsed = parsePersonnelSheet(values, String(campaign.code));
  const errors = [...parsed.errors];
  const profileRows = (profiles ?? []) as ProfileRow[];
  const profilesByUsername = new Map<string, ProfileRow[]>();
  profileRows.forEach((profile) => {
    const username = profile.username?.trim().toLowerCase();
    if (!username) return;
    profilesByUsername.set(username, [...(profilesByUsername.get(username) ?? []), profile]);
  });

  const resolvedRows = parsed.rows.map((row) => {
    const matches = row.username ? profilesByUsername.get(row.username) ?? [] : [];
    if (matches.length > 1) errors.push(`Dòng ${row.rowNumber}: username “${row.username}” khớp nhiều tài khoản.`);
    const profile = matches.length === 1 ? matches[0] : null;
    if (
      profile?.employee_code?.trim() &&
      profile.employee_code.trim().toLowerCase() !== row.employeeCode.toLowerCase()
    ) {
      errors.push(`Dòng ${row.rowNumber}: mã nhân viên không khớp tài khoản “${row.username}”.`);
    }
    if (row.canReport && !profile) {
      errors.push(`Dòng ${row.rowNumber}: người báo cáo “${row.username || row.fullName}” chưa liên kết tài khoản.`);
    }
    return { ...row, profileId: profile?.id ?? null };
  });

  const groupCodes = new Set(resolvedRows.map((row) => row.groupCode));
  const subgroupKeys = new Set(
    resolvedRows
      .filter((row) => row.subgroupCode)
      .map((row) => `${row.groupCode}/${row.subgroupCode}`)
  );
  resolvedRows.forEach((row) => {
    row.scopeCodes.forEach((scope) => {
      if (!groupCodes.has(scope) && !subgroupKeys.has(scope)) {
        errors.push(`Dòng ${row.rowNumber}: phạm vi “${scope}” không khớp mã nhóm hoặc NHÓM/PHÂN_NHÓM.`);
      }
    });
  });

  const existingByEmployee = new Map(
    (members ?? []).map((member) => [String(member.employee_code ?? "").trim().toLowerCase(), member])
  );
  let added = 0;
  let updated = 0;
  let unlinked = 0;
  resolvedRows.forEach((row) => {
    if (existingByEmployee.has(row.employeeCode.toLowerCase())) updated += 1;
    else added += 1;
    if (!row.profileId) unlinked += 1;
  });
  const incomingEmployeeCodes = new Set(resolvedRows.map((row) => row.employeeCode.toLowerCase()));
  const deactivatedMembers = (members ?? []).filter(
    (member) => Boolean(member.is_active) && !incomingEmployeeCodes.has(String(member.employee_code ?? "").trim().toLowerCase())
  );
  const deactivatedIds = deactivatedMembers.map((member) => String(member.id));
  let affectedWorkOrders = 0;
  if (deactivatedIds.length > 0) {
    const { count, error } = await supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", campaignId)
      .or(`assigned_member_id.in.(${deactivatedIds.join(",")}),reporter_member_id.in.(${deactivatedIds.join(",")})`);
    if (error) throw new Error(error.message);
    affectedWorkOrders = count ?? 0;
    if (affectedWorkOrders > 0) {
      errors.push(`${affectedWorkOrders} WO đang dùng nhân sự sẽ bị ngừng sử dụng; hãy cập nhật assignee/reporter trước khi apply.`);
    }
  }

  const checksum = checksumOf(campaignId, Number(campaign.version), values);
  return {
    status: 200 as const,
    campaign: {
      id: String(campaign.id),
      code: String(campaign.code),
      status: String(campaign.status),
      version: Number(campaign.version)
    },
    sheetName,
    checksum,
    rows: resolvedRows,
    errors: [...new Set(errors)],
    summary: {
      total: resolvedRows.length,
      added,
      updated,
      deactivated: deactivatedMembers.length,
      unlinked,
      affectedWorkOrders
    }
  };
};

export const POST = async (
  request: Request,
  context: { params: Promise<{ campaignId: string }> }
): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) return errorResponse(forbiddenOriginMessage, 403);
  const { campaignId } = await context.params;
  if (!isUuid(campaignId)) return errorResponse("Mã đợt BDTT không hợp lệ.", 400);
  const supabase = await createServerSupabaseClient();
  if (!supabase) return errorResponse("Chưa cấu hình Supabase server.", 503);
  const auth = await getAuthenticatedDataAdmin(request, supabase);
  if (!auth.ok) return errorResponse(auth.error, auth.status);

  try {
    const preview = await loadPreview(supabase, campaignId);
    if ("error" in preview) return errorResponse(preview.error || "Không tạo được preview nhân sự.", preview.status);
    return NextResponse.json({ ok: true, preview });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Không đọc được tab nhân sự.", 500);
  }
};

export const PUT = async (
  request: Request,
  context: { params: Promise<{ campaignId: string }> }
): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) return errorResponse(forbiddenOriginMessage, 403);
  const { campaignId } = await context.params;
  if (!isUuid(campaignId)) return errorResponse("Mã đợt BDTT không hợp lệ.", 400);
  const supabase = await createServerSupabaseClient();
  if (!supabase) return errorResponse("Chưa cấu hình Supabase server.", 503);
  const auth = await getAuthenticatedDataAdmin(request, supabase);
  if (!auth.ok) return errorResponse(auth.error, auth.status);
  const body = (await request.json().catch(() => null)) as ApplyBody | null;

  try {
    const preview = await loadPreview(supabase, campaignId);
    if ("error" in preview) return errorResponse(preview.error || "Không tạo được preview nhân sự.", preview.status);
    if (!body?.checksum || body.checksum !== preview.checksum) {
      return errorResponse("Tab NHAN_SU đã thay đổi. Hãy preview lại trước khi apply.", 409);
    }
    if (!Number.isInteger(body.expectedVersion) || body.expectedVersion !== preview.campaign.version) {
      return errorResponse("Đợt BDTT đã thay đổi. Hãy tải lại và preview lại.", 409);
    }
    if (preview.errors.length > 0) {
      return errorResponse("Preview còn lỗi nghiêm trọng nên chưa thể apply.", 409);
    }

    const { data, error } = await supabase.rpc("import_bdtt_campaign_personnel", {
      p_campaign_id: campaignId,
      p_expected_version: body.expectedVersion,
      p_actor_id: auth.profile.id,
      p_rows: preview.rows
    });
    if (error) {
      const status = error.code === "40001" ? 409 : error.code === "42501" ? 403 : 400;
      return errorResponse(error.message, status);
    }
    return NextResponse.json({ ok: true, result: data });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Không apply được nhân sự.", 500);
  }
};
