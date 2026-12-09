import type { SupabaseClient } from "@supabase/supabase-js";
import { isDataAdminAccount, isGlobalReadOnlyAccount, isZoneViewerAccount } from "@/lib/permissions";
import type {
  AuthAccount,
  CampaignGroup,
  CampaignMember,
  CampaignPlanPoint,
  CampaignScheduleEvent,
  CampaignStatus,
  CampaignSubgroup,
  CampaignSummary,
  OrgRole
} from "@/types/domain";

interface DbCampaign {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly campaign_year: number;
  readonly status: CampaignStatus;
  readonly version: number;
  readonly start_date: string;
  readonly finish_date: string;
  readonly archived_at: string | null;
}

interface DbCampaignMember {
  readonly id: string;
  readonly campaign_id: string;
  readonly profile_id: string | null;
  readonly employee_code: string | null;
  readonly username: string | null;
  readonly email: string | null;
  readonly full_name: string;
  readonly resource_name: string | null;
  readonly group_id: string | null;
  readonly subgroup_id: string | null;
  readonly role_code: OrgRole;
  readonly title: string | null;
  readonly assignment: string | null;
  readonly can_report: boolean;
  readonly is_active: boolean;
}

interface DbCampaignScope {
  readonly member_id: string;
  readonly group_id: string;
  readonly subgroup_id: string | null;
}

export interface CampaignData {
  readonly campaigns: CampaignSummary[];
  readonly activeCampaign: CampaignSummary | null;
  readonly selectedCampaign: CampaignSummary;
  readonly groups: CampaignGroup[];
  readonly subgroups: CampaignSubgroup[];
  readonly members: CampaignMember[];
  readonly planPoints: CampaignPlanPoint[];
  readonly scheduleEvents: CampaignScheduleEvent[];
}

export class CampaignApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "CampaignApiError";
    this.status = status;
  }
}

const text = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const toCampaign = (row: DbCampaign): CampaignSummary => ({
  id: row.id,
  code: row.code,
  name: row.name,
  year: row.campaign_year,
  status: row.status,
  version: row.version,
  startDate: row.start_date,
  finishDate: row.finish_date,
  archivedAt: row.archived_at ?? undefined
});

const isManagementRole = (role: OrgRole): boolean =>
  !["member", "placeholder"].includes(role);

export const getRequestedCampaignId = (request: Request): string | null => {
  const value = new URL(request.url).searchParams.get("campaignId");
  return value?.trim() || null;
};
/**
 * Chọn đợt BDTT mà tài khoản được xem (chỉ đọc bảng đợt + thành viên của mình).
 * Dùng riêng khi chỉ cần biết đợt đang chọn, không cần nhóm/thành viên/kế hoạch.
 */
export const selectAccessibleCampaign = async ({
  supabase,
  account,
  profileId,
  requestedCampaignId
}: {
  readonly supabase: SupabaseClient;
  readonly account: AuthAccount;
  readonly profileId: string;
  readonly requestedCampaignId?: string | null;
}): Promise<{
  readonly campaigns: CampaignData["campaigns"];
  readonly activeCampaign: CampaignData["activeCampaign"];
  readonly selectedCampaign: CampaignData["selectedCampaign"];
}> => {
  const [{ data: campaignRows, error: campaignError }, { data: membershipRows, error: membershipError }] =
    await Promise.all([
      supabase
        .from("bdtt_campaigns")
        .select("id, code, name, campaign_year, status, version, start_date, finish_date, archived_at")
        .order("campaign_year", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("bdtt_campaign_members")
        .select("campaign_id, role_code, is_active")
        .eq("profile_id", profileId)
    ]);

  if (campaignError) throw new CampaignApiError(campaignError.message, 500);
  if (membershipError) throw new CampaignApiError(membershipError.message, 500);

  const allCampaigns = ((campaignRows ?? []) as DbCampaign[]).map(toCampaign);
  const membershipByCampaign = new Map(
    ((membershipRows ?? []) as Array<{ campaign_id: string; role_code: OrgRole; is_active: boolean }>).map(
      (row) => [row.campaign_id, row]
    )
  );
  const dataAdmin = isDataAdminAccount(account);
  const activeOnlyViewer = isGlobalReadOnlyAccount(account) || isZoneViewerAccount(account);
  const campaigns = dataAdmin
    ? allCampaigns
    : activeOnlyViewer
      ? allCampaigns.filter((campaign) => campaign.status === "active")
    : allCampaigns.filter((campaign) => {
        const membership = membershipByCampaign.get(campaign.id);
        if (!membership?.is_active) return false;
        if (campaign.status === "active") return true;
        return campaign.status === "archived" && isManagementRole(membership.role_code);
      });
  const activeCampaign = allCampaigns.find((campaign) => campaign.status === "active") ?? null;
  const selectedCampaign = requestedCampaignId
    ? campaigns.find((campaign) => campaign.id === requestedCampaignId) ?? null
    : activeCampaign && campaigns.some((campaign) => campaign.id === activeCampaign.id)
      ? activeCampaign
      : campaigns[0] ?? null;

  if (!selectedCampaign) {
    throw new CampaignApiError(
      requestedCampaignId
        ? "Bạn không có quyền xem đợt BDTT này."
        : "Không tìm thấy đợt BDTT có thể truy cập.",
      requestedCampaignId ? 403 : 404
    );
  }

  return { campaigns, activeCampaign, selectedCampaign };
};

export const loadCampaignData = async ({
  supabase,
  account,
  profileId,
  requestedCampaignId
}: {
  readonly supabase: SupabaseClient;
  readonly account: AuthAccount;
  readonly profileId: string;
  readonly requestedCampaignId?: string | null;
}): Promise<CampaignData> => {
  const { campaigns, activeCampaign, selectedCampaign } = await selectAccessibleCampaign({
    supabase,
    account,
    profileId,
    requestedCampaignId
  });

  const [groupsResult, subgroupsResult, membersResult, scopesResult, planResult, scheduleResult] = await Promise.all([
    supabase
      .from("bdtt_campaign_groups")
      .select("id, campaign_id, code, name, sort_order")
      .eq("campaign_id", selectedCampaign.id)
      .order("sort_order")
      .order("name"),
    supabase
      .from("bdtt_campaign_subgroups")
      .select("id, campaign_id, group_id, code, name, sort_order")
      .eq("campaign_id", selectedCampaign.id)
      .order("sort_order")
      .order("name"),
    supabase
      .from("bdtt_campaign_members")
      .select("id, campaign_id, profile_id, employee_code, username, email, full_name, resource_name, group_id, subgroup_id, role_code, title, assignment, can_report, is_active")
      .eq("campaign_id", selectedCampaign.id)
      .order("full_name"),
    supabase
      .from("bdtt_campaign_member_scopes")
      .select("member_id, group_id, subgroup_id")
      .eq("campaign_id", selectedCampaign.id),
    supabase
      .from("bdtt_campaign_plan_points")
      .select("id, campaign_id, plan_date, planned_percent")
      .eq("campaign_id", selectedCampaign.id)
      .order("plan_date"),
    supabase
      .from("bdtt_campaign_schedule_events")
      .select("id, campaign_id, event_code, title, phase, area, component, note, start_at, finish_at, sort_order")
      .eq("campaign_id", selectedCampaign.id)
      .order("start_at")
      .order("sort_order")
  ]);

  const firstError = [groupsResult.error, subgroupsResult.error, membersResult.error, scopesResult.error, planResult.error, scheduleResult.error].find(Boolean);
  if (firstError) throw new CampaignApiError(firstError.message, 500);

  const groups: CampaignGroup[] = (groupsResult.data ?? []).map((row) => ({
    id: String(row.id),
    campaignId: String(row.campaign_id),
    code: text(row.code),
    name: text(row.name),
    sortOrder: Number(row.sort_order) || 0
  }));
  const subgroups: CampaignSubgroup[] = (subgroupsResult.data ?? []).map((row) => ({
    id: String(row.id),
    campaignId: String(row.campaign_id),
    groupId: String(row.group_id),
    code: text(row.code),
    name: text(row.name),
    sortOrder: Number(row.sort_order) || 0
  }));
  const scopesByMember = new Map<string, DbCampaignScope[]>();
  ((scopesResult.data ?? []) as DbCampaignScope[]).forEach((scope) => {
    scopesByMember.set(scope.member_id, [...(scopesByMember.get(scope.member_id) ?? []), scope]);
  });
  const members: CampaignMember[] = ((membersResult.data ?? []) as DbCampaignMember[]).map((row) => {
    const scopes = scopesByMember.get(row.id) ?? [];
    return {
      id: row.id,
      campaignId: row.campaign_id,
      profileId: row.profile_id ?? undefined,
      employeeCode: text(row.employee_code),
      username: text(row.username) || undefined,
      email: text(row.email) || undefined,
      fullName: text(row.full_name),
      resourceName: text(row.resource_name),
      groupId: row.group_id ?? undefined,
      subgroupId: row.subgroup_id ?? undefined,
      roleCode: row.role_code,
      title: text(row.title),
      assignment: text(row.assignment),
      canReport: Boolean(row.can_report),
      isActive: Boolean(row.is_active),
      managedGroupIds: [...new Set(scopes.map((scope) => scope.group_id))],
      managedSubgroupIds: [...new Set(scopes.map((scope) => scope.subgroup_id).filter((id): id is string => Boolean(id)))]
    };
  });

  const planPoints: CampaignPlanPoint[] = (planResult.data ?? []).map((row) => ({
    id: String(row.id),
    campaignId: String(row.campaign_id),
    date: String(row.plan_date),
    plannedPercent: Number(row.planned_percent) || 0
  }));
  const scheduleEvents: CampaignScheduleEvent[] = (scheduleResult.data ?? []).map((row) => ({
    id: String(row.id),
    campaignId: String(row.campaign_id),
    code: text(row.event_code),
    title: text(row.title),
    phase: text(row.phase),
    area: text(row.area),
    component: text(row.component),
    note: text(row.note),
    startAt: String(row.start_at),
    finishAt: row.finish_at ? String(row.finish_at) : undefined,
    sortOrder: Number(row.sort_order) || 0
  }));

  return { campaigns, activeCampaign, selectedCampaign, groups, subgroups, members, planPoints, scheduleEvents };
};
export const assertCampaignWritable = (
  campaign: CampaignSummary,
  account: Pick<AuthAccount, "username">
): void => {
  if (campaign.status === "active") return;
  if (campaign.status === "correction" && isDataAdminAccount(account)) return;
  throw new CampaignApiError("Đợt BDTT hiện đang ở chế độ chỉ xem.", 409);
};
export const resolveWritableCampaign = async ({
  supabase,
  account,
  campaignId,
  expectedVersion
}: {
  readonly supabase: SupabaseClient;
  readonly account: Pick<AuthAccount, "username">;
  readonly campaignId?: string | null;
  readonly expectedVersion?: number | null;
}): Promise<CampaignSummary> => {
  let query = supabase
    .from("bdtt_campaigns")
    .select("id, code, name, campaign_year, status, version, start_date, finish_date, archived_at")
    .limit(1);
  query = campaignId ? query.eq("id", campaignId) : query.eq("status", "active");
  const { data, error } = await query.maybeSingle();
  if (error) throw new CampaignApiError(error.message, 500);
  if (!data) throw new CampaignApiError("Không tìm thấy đợt BDTT.", 404);
  const campaign = toCampaign(data as DbCampaign);
  assertCampaignWritable(campaign, account);
  if (expectedVersion && campaign.version !== expectedVersion) {
    throw new CampaignApiError("Dữ liệu đợt BDTT đã thay đổi. Hãy tải lại trang.", 409);
  }
  return campaign;
};
export const resolveWritableTaskCampaign = async ({
  supabase,
  account,
  taskId,
  requestedCampaignId,
  expectedVersion
}: {
  readonly supabase: SupabaseClient;
  readonly account: Pick<AuthAccount, "username">;
  readonly taskId: string;
  readonly requestedCampaignId?: string | null;
  readonly expectedVersion?: number | null;
}): Promise<CampaignSummary> => {
  const { data: task, error } = await supabase
    .from("tasks")
    .select("campaign_id")
    .eq("id", taskId)
    .maybeSingle();
  if (error) throw new CampaignApiError(error.message, 500);
  if (!task?.campaign_id) throw new CampaignApiError("Không xác định được đợt BDTT của WO.", 404);
  if (requestedCampaignId && requestedCampaignId !== task.campaign_id) {
    throw new CampaignApiError("WO không thuộc đợt BDTT đang chọn.", 409);
  }
  return resolveWritableCampaign({
    supabase,
    account,
    campaignId: String(task.campaign_id),
    expectedVersion
  });
};
export const resolveDataAdminEditableCampaign = async ({
  supabase,
  account,
  campaignId,
  expectedVersion
}: {
  readonly supabase: SupabaseClient;
  readonly account: AuthAccount;
  readonly campaignId?: string | null;
  readonly expectedVersion?: number | null;
}): Promise<CampaignSummary> => {
  if (!isDataAdminAccount(account)) throw new CampaignApiError("Chỉ DATA admin được chuẩn bị campaign.", 403);
  let query = supabase
    .from("bdtt_campaigns")
    .select("id, code, name, campaign_year, status, version, start_date, finish_date, archived_at")
    .limit(1);
  query = campaignId ? query.eq("id", campaignId) : query.eq("status", "active");
  const { data, error } = await query.maybeSingle();
  if (error) throw new CampaignApiError(error.message, 500);
  if (!data) throw new CampaignApiError("Không tìm thấy đợt BDTT.", 404);
  const campaign = toCampaign(data as DbCampaign);
  if (!["draft", "active", "correction"].includes(campaign.status)) {
    throw new CampaignApiError("Đợt BDTT hiện đang ở chế độ chỉ xem.", 409);
  }
  if (expectedVersion && campaign.version !== expectedVersion) {
    throw new CampaignApiError("Dữ liệu đợt BDTT đã thay đổi. Hãy tải lại trang.", 409);
  }
  return campaign;
};

export const resolveCampaignAccount = async ({
  supabase,
  campaignId,
  profileId,
  account
}: {
  readonly supabase: SupabaseClient;
  readonly campaignId: string;
  readonly profileId: string;
  readonly account: AuthAccount;
}): Promise<AuthAccount> => {
  const { data: member, error: memberError } = await supabase
    .from("bdtt_campaign_members")
    .select("id, full_name, resource_name, group_id, subgroup_id, role_code, title, assignment, is_active")
    .eq("campaign_id", campaignId)
    .eq("profile_id", profileId)
    .eq("is_active", true)
    .maybeSingle();
  if (memberError) throw new CampaignApiError(memberError.message, 500);
  if (!member) {
    if (isDataAdminAccount(account)) return { ...account, id: profileId };
    throw new CampaignApiError("Tài khoản không thuộc cơ cấu nhân sự của đợt BDTT này.", 403);
  }
  const [{ data: groups, error: groupsError }, { data: subgroups, error: subgroupsError }, { data: scopes, error: scopesError }] =
    await Promise.all([
      supabase.from("bdtt_campaign_groups").select("id, name").eq("campaign_id", campaignId),
      supabase.from("bdtt_campaign_subgroups").select("id, group_id, code").eq("campaign_id", campaignId),
      supabase
        .from("bdtt_campaign_member_scopes")
        .select("group_id, subgroup_id")
        .eq("campaign_id", campaignId)
        .eq("member_id", member.id)
    ]);
  const firstError = groupsError ?? subgroupsError ?? scopesError;
  if (firstError) throw new CampaignApiError(firstError.message, 500);
  const groupById = new Map((groups ?? []).map((group) => [String(group.id), String(group.name)]));
  const subgroupById = new Map((subgroups ?? []).map((subgroup) => [String(subgroup.id), subgroup]));
  const managementRole = !["member", "placeholder"].includes(String(member.role_code));
  return {
    ...account,
    id: profileId,
    fullName: text(member.full_name) || account.fullName,
    resourceName: text(member.resource_name) || account.resourceName,
    role: isDataAdminAccount(account) || managementRole ? "admin" : "worker",
    orgGroup: member.group_id ? groupById.get(String(member.group_id)) ?? "" : "",
    subgroup: member.subgroup_id ? String(subgroupById.get(String(member.subgroup_id))?.code ?? "") : "",
    orgRole: member.role_code as OrgRole,
    orgTitle: text(member.title) || account.orgTitle,
    orgAssignment: text(member.assignment) || account.orgAssignment,
    managedGroups: [...new Set((scopes ?? []).map((scope) => groupById.get(String(scope.group_id))).filter((name): name is string => Boolean(name)))],
    managedSubgroups: [...new Set((scopes ?? []).flatMap((scope) => {
      if (!scope.subgroup_id) return [];
      const subgroup = subgroupById.get(String(scope.subgroup_id));
      const groupName = groupById.get(String(scope.group_id));
      return subgroup && groupName ? [`${groupName}::${String(subgroup.code)}`] : [];
    }))]
  };
};
