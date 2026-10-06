import type { SupabaseClient } from "@supabase/supabase-js";
import { getActiveBdttTrialRun } from "@/lib/api/demoMode";
import type {
  AppData,
  BdttAbnormality,
  CampaignGroup,
  CampaignMember,
  CampaignSubgroup,
  OrgRole,
  Profile,
  ProgressRecord,
  Task
} from "@/types/domain";

const PAGE_SIZE = 1000;

interface DbProfile {
  readonly id: string;
  readonly username: string | null;
  readonly email: string | null;
  readonly employee_code: string | null;
  readonly full_name: string | null;
  readonly resource_name: string | null;
  readonly role: "admin" | "worker" | null;
  readonly must_change_password: boolean | null;
}

interface DbCampaignGroup {
  readonly id: string;
  readonly campaign_id: string;
  readonly code: string;
  readonly name: string;
  readonly sort_order: number;
}

interface DbCampaignSubgroup {
  readonly id: string;
  readonly campaign_id: string;
  readonly group_id: string;
  readonly code: string;
  readonly name: string;
  readonly sort_order: number;
}

interface DbCampaignMember {
  readonly id: string;
  readonly campaign_id: string;
  readonly profile_id: string | null;
  readonly employee_code: string;
  readonly username: string;
  readonly email: string;
  readonly full_name: string;
  readonly resource_name: string;
  readonly group_id: string | null;
  readonly subgroup_id: string | null;
  readonly role_code: OrgRole;
  readonly title: string;
  readonly assignment: string;
  readonly can_report: boolean;
  readonly is_active: boolean;
}

interface DbCampaignMemberScope {
  readonly id: string;
  readonly member_id: string;
  readonly group_id: string;
  readonly subgroup_id: string | null;
}

interface DbTask {
  readonly id: string;
  readonly campaign_id: string;
  readonly assigned_member_id: string | null;
  readonly reporter_member_id: string | null;
  readonly stt: number | null;
  readonly wo: string | null;
  readonly tagname: string | null;
  readonly task_name: string | null;
  readonly nhom: string | null;
  readonly don_vi: string | null;
  readonly section: string | null;
  readonly duration: string | null;
  readonly priority: number | null;
  readonly start_date: string | null;
  readonly finish_date: string | null;
  readonly resource_name: string | null;
  readonly nhom_truong: string | null;
  readonly assigned_to: string | null;
  readonly reporter_id: string | null;
  readonly task_source: "plan" | "ad_hoc" | null;
  readonly progress_mode: "continuous" | "binary" | null;
  readonly created_by: string | null;
  readonly updated_by: string | null;
  readonly is_cancelled: boolean | null;
  readonly cancel_reason: string | null;
  readonly trial_run_id: string | null;
}

interface DbProgress {
  readonly campaign_id: string;
  readonly reporter_member_id: string | null;
  readonly task_id: string;
  readonly user_id: string;
  readonly report_date: string;
  readonly percent: number;
  readonly note: string | null;
  readonly photo_path: string | null;
  readonly photo_paths: string[] | null;
  readonly submitted_at: string | null;
  readonly submitted_by: string | null;
  readonly trial_run_id: string | null;
}

interface DbAbnormality {
  readonly id: string;
  readonly task_id: string | null;
  readonly title: string;
  readonly description: string | null;
  readonly location: string | null;
  readonly severity: BdttAbnormality["severity"];
  readonly status: BdttAbnormality["status"];
  readonly reported_by: string;
  readonly assigned_to: string | null;
  readonly resolution_note: string | null;
  readonly resolved_at: string | null;
  readonly closed_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
  readonly trial_run_id: string | null;
}

const text = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const listAll = async <TRow>(
  supabase: SupabaseClient,
  table: string,
  columns: string,
  orderColumn: string,
  campaignId?: string
): Promise<TRow[]> => {
  const rows: TRow[] = [];
  let page = 0;
  while (true) {
    let query = supabase
      .from(table)
      .select(columns)
      .order(orderColumn, { ascending: true })
      .order("id", { ascending: true });
    if (campaignId) query = query.eq("campaign_id", campaignId);
    const { data, error } = await query.range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as unknown as TRow[]));
    if (!data || data.length < PAGE_SIZE) break;
    page += 1;
  }
  return rows;
};

const listProfiles = async (supabase: SupabaseClient): Promise<DbProfile[]> => {
  const baseColumns =
    "id, username, email, employee_code, full_name, resource_name, role, must_change_password";
  return listAll<DbProfile>(supabase, "profiles", baseColumns, "username");
};

const buildCampaignProfiles = ({
  profileRows,
  memberRows,
  groupRows,
  subgroupRows,
  scopeRows
}: {
  readonly profileRows: readonly DbProfile[];
  readonly memberRows: readonly DbCampaignMember[];
  readonly groupRows: readonly DbCampaignGroup[];
  readonly subgroupRows: readonly DbCampaignSubgroup[];
  readonly scopeRows: readonly DbCampaignMemberScope[];
}): { readonly profiles: Profile[]; readonly memberIdToProfileId: Map<string, string> } => {
  const dbProfileById = new Map(profileRows.map((profile) => [profile.id, profile]));
  const groupById = new Map(groupRows.map((group) => [group.id, group]));
  const subgroupById = new Map(subgroupRows.map((subgroup) => [subgroup.id, subgroup]));
  const scopesByMember = new Map<string, DbCampaignMemberScope[]>();
  scopeRows.forEach((scope) => {
    scopesByMember.set(scope.member_id, [...(scopesByMember.get(scope.member_id) ?? []), scope]);
  });
  const memberIdToProfileId = new Map<string, string>();
  const profiles = memberRows.map((member): Profile => {
    const dbProfile = member.profile_id ? dbProfileById.get(member.profile_id) : undefined;
    const id = member.profile_id ?? `campaign-member-${member.id}`;
    memberIdToProfileId.set(member.id, id);
    const group = member.group_id ? groupById.get(member.group_id) : undefined;
    const subgroup = member.subgroup_id ? subgroupById.get(member.subgroup_id) : undefined;
    const scopes = scopesByMember.get(member.id) ?? [];
    const managedGroups = [...new Set(scopes
      .map((scope) => groupById.get(scope.group_id)?.name)
      .filter((name): name is string => Boolean(name)))];
    const managedSubgroups = [...new Set(scopes.flatMap((scope) => {
      if (!scope.subgroup_id) return [];
      const scopedGroup = groupById.get(scope.group_id);
      const scopedSubgroup = subgroupById.get(scope.subgroup_id);
      return scopedGroup && scopedSubgroup
        ? [`${scopedGroup.name}::${scopedSubgroup.code}`]
        : [];
    }))];
    const managementRole = !["member", "placeholder"].includes(member.role_code);
    return {
      id,
      username: text(member.username) || text(dbProfile?.username) || id,
      email: text(member.email) || text(dbProfile?.email),
      employeeCode: text(member.employee_code) || text(dbProfile?.employee_code),
      fullName: text(member.full_name) || text(dbProfile?.full_name) || id,
      resourceName: text(member.resource_name) || text(dbProfile?.resource_name),
      nhom: subgroup?.code ?? group?.name ?? "",
      nhomTruong: managementRole ? text(member.full_name) : "",
      role: managementRole || dbProfile?.role === "admin" ? "admin" : "worker",
      orgGroup: group?.name ?? "",
      subgroup: subgroup?.code ?? "",
      orgRole: member.role_code,
      orgTitle: text(member.title) || member.role_code,
      orgAssignment: text(member.assignment),
      managedGroups,
      managedSubgroups,
      isPlaceholder: member.role_code === "placeholder" || !member.profile_id,
      canLogin: member.is_active && Boolean(member.profile_id),
      mustChangePassword: Boolean(dbProfile?.must_change_password)
    };
  });
  return { profiles, memberIdToProfileId };
};

const toPriority = (value: number | null): 1 | 2 | 3 =>
  value === 1 || value === 3 ? value : 2;

export const loadBdttAbnormalities = async (
  supabase: SupabaseClient,
  trialRunId: string | null,
  campaignId?: string
): Promise<BdttAbnormality[]> => {
  const rows = await listAll<DbAbnormality>(
    supabase,
    "bdtt_abnormalities",
    "id, task_id, title, description, location, severity, status, reported_by, assigned_to, resolution_note, resolved_at, closed_at, created_at, updated_at, trial_run_id",
    "created_at",
    campaignId
  );
  return rows
    .filter((row) => trialRunId ? row.trial_run_id === trialRunId : !row.trial_run_id)
    .map((row) => ({
      id: row.id,
      taskId: row.task_id ?? undefined,
      title: text(row.title),
      description: text(row.description),
      location: text(row.location),
      severity: row.severity,
      status: row.status,
      reportedBy: row.reported_by,
      assignedTo: row.assigned_to ?? undefined,
      resolutionNote: text(row.resolution_note),
      photoPaths: [],
      resolvedAt: row.resolved_at ?? undefined,
      closedAt: row.closed_at ?? undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));
};

export const loadBdttSnapshot = async (
  supabase: SupabaseClient,
  requestedCampaignId?: string | null
): Promise<AppData> => {
  const campaignQuery = requestedCampaignId
    ? supabase
        .from("bdtt_campaigns")
        .select("id, code, name, campaign_year, status, version, start_date, finish_date, archived_at")
        .eq("id", requestedCampaignId)
        .maybeSingle()
    : supabase
        .from("bdtt_campaigns")
        .select("id, code, name, campaign_year, status, version, start_date, finish_date, archived_at")
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
  const { data: campaignRow, error: campaignError } = await campaignQuery;
  if (campaignError) throw new Error(campaignError.message);
  if (!campaignRow) throw new Error("Không tìm thấy đợt BDTT.");
  const campaign = {
    id: String(campaignRow.id),
    code: String(campaignRow.code),
    name: String(campaignRow.name),
    year: Number(campaignRow.campaign_year),
    status: campaignRow.status,
    version: Number(campaignRow.version),
    startDate: String(campaignRow.start_date),
    finishDate: String(campaignRow.finish_date),
    archivedAt: campaignRow.archived_at ? String(campaignRow.archived_at) : undefined
  } as const;
  const trialRun = await getActiveBdttTrialRun(supabase, campaign.id);
  const [
    profileRows,
    groupRows,
    subgroupRows,
    memberRows,
    scopeRows,
    taskRows,
    progressRows,
    latestBatchResult
  ] = await Promise.all([
    listProfiles(supabase),
    listAll<DbCampaignGroup>(
      supabase,
      "bdtt_campaign_groups",
      "id, campaign_id, code, name, sort_order",
      "sort_order",
      campaign.id
    ),
    listAll<DbCampaignSubgroup>(
      supabase,
      "bdtt_campaign_subgroups",
      "id, campaign_id, group_id, code, name, sort_order",
      "sort_order",
      campaign.id
    ),
    listAll<DbCampaignMember>(
      supabase,
      "bdtt_campaign_members",
      "id, campaign_id, profile_id, employee_code, username, email, full_name, resource_name, group_id, subgroup_id, role_code, title, assignment, can_report, is_active",
      "full_name",
      campaign.id
    ),
    listAll<DbCampaignMemberScope>(
      supabase,
      "bdtt_campaign_member_scopes",
      "id, member_id, group_id, subgroup_id",
      "member_id",
      campaign.id
    ),
    listAll<DbTask>(
      supabase,
      "tasks",
      "id, campaign_id, assigned_member_id, reporter_member_id, stt, wo, tagname, task_name, nhom, don_vi, section, duration, priority, start_date, finish_date, resource_name, nhom_truong, assigned_to, reporter_id, task_source, progress_mode, created_by, updated_by, is_cancelled, cancel_reason, trial_run_id",
      "stt",
      campaign.id
    ).then((rows) =>
      rows.filter((row) => !row.trial_run_id || row.trial_run_id === trialRun?.id)
    ),
    listAll<DbProgress>(
      supabase,
      "progress",
      "campaign_id, reporter_member_id, task_id, user_id, report_date, percent, note, photo_path, photo_paths, submitted_at, submitted_by, trial_run_id",
      "report_date",
      campaign.id
    ).then((rows) =>
      rows.filter((row) => !row.trial_run_id || row.trial_run_id === trialRun?.id)
    ),
    supabase
      .from("import_batches")
      .select("id, file_name, imported_at, row_count")
      .eq("campaign_id", campaign.id)
      .eq("status", "applied")
      .order("imported_at", { ascending: false })
      .limit(1)
      .maybeSingle()
  ]);
  if (latestBatchResult.error) throw new Error(latestBatchResult.error.message);

  const { profiles, memberIdToProfileId } = buildCampaignProfiles({
    profileRows,
    memberRows,
    groupRows,
    subgroupRows,
    scopeRows
  });
  const tasks: Task[] = taskRows.map((row, index) => ({
    campaignId: row.campaign_id,
    assignedMemberId: row.assigned_member_id,
    reporterMemberId: row.reporter_member_id,
    id: row.id,
    stt: row.stt ?? index + 1,
    taskName: text(row.task_name),
    wo: text(row.wo),
    tagname: text(row.tagname),
    nhom: text(row.nhom),
    donVi: text(row.don_vi),
    section: text(row.section),
    duration: text(row.duration),
    priority: toPriority(row.priority),
    startDate: text(row.start_date),
    finishDate: text(row.finish_date),
    resourceName: text(row.resource_name),
    nhomTruong: text(row.nhom_truong),
    assignedTo:
      (row.assigned_member_id ? memberIdToProfileId.get(row.assigned_member_id) : null) ??
      row.assigned_to,
    reporterId:
      (row.reporter_member_id ? memberIdToProfileId.get(row.reporter_member_id) : null) ??
      row.reporter_id ??
      row.assigned_to,
    taskSource: row.task_source === "ad_hoc" ? "ad_hoc" : "plan",
    progressMode: row.progress_mode === "binary" ? "binary" : "continuous",
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    isCancelled: Boolean(row.is_cancelled),
    cancelReason: text(row.cancel_reason)
  }));
  const progress: ProgressRecord[] = progressRows.map((row) => ({
    campaignId: row.campaign_id,
    reporterMemberId: row.reporter_member_id,
    taskId: row.task_id,
    userId:
      (row.reporter_member_id ? memberIdToProfileId.get(row.reporter_member_id) : null) ??
      row.user_id,
    reportDate: row.report_date,
    percent: row.percent,
    note: text(row.note),
    photoPath: text(row.photo_path) || undefined,
    photoPaths: row.photo_paths ?? [],
    submittedAt: text(row.submitted_at) || undefined,
    submittedBy: text(row.submitted_by) || undefined
  }));
  const batch = latestBatchResult.data as {
    id: string;
    file_name: string;
    imported_at: string;
    row_count: number | null;
  } | null;

  return {
    campaigns: [campaign],
    activeCampaign: campaign.status === "active" ? campaign : null,
    selectedCampaign: campaign,
    campaignGroups: groupRows.map((group): CampaignGroup => ({
      id: group.id,
      campaignId: group.campaign_id,
      code: group.code,
      name: group.name,
      sortOrder: group.sort_order
    })),
    campaignSubgroups: subgroupRows.map((subgroup): CampaignSubgroup => ({
      id: subgroup.id,
      campaignId: subgroup.campaign_id,
      groupId: subgroup.group_id,
      code: subgroup.code,
      name: subgroup.name,
      sortOrder: subgroup.sort_order
    })),
    campaignMembers: memberRows.map((member): CampaignMember => ({
      id: member.id,
      campaignId: member.campaign_id,
      profileId: member.profile_id ?? undefined,
      employeeCode: member.employee_code,
      username: member.username || undefined,
      email: member.email || undefined,
      fullName: member.full_name,
      resourceName: member.resource_name,
      groupId: member.group_id ?? undefined,
      subgroupId: member.subgroup_id ?? undefined,
      roleCode: member.role_code,
      title: member.title,
      assignment: member.assignment,
      canReport: member.can_report,
      isActive: member.is_active,
      managedGroupIds: scopeRows
        .filter((scope) => scope.member_id === member.id)
        .map((scope) => scope.group_id),
      managedSubgroupIds: scopeRows
        .filter((scope) => scope.member_id === member.id && scope.subgroup_id)
        .map((scope) => scope.subgroup_id as string)
    })),
    accounts: [],
    profiles,
    tasks,
    progress,
    dailySnapshots: [],
    offlineQueue: [],
    activeUserId: null,
    planVersion: batch
      ? {
          batchId: batch.id,
          fileName: batch.file_name,
          importedAt: batch.imported_at,
          rowCount: batch.row_count ?? tasks.length
        }
      : undefined,
    trialRun: trialRun
      ? { id: trialRun.id, name: trialRun.name, startedAt: trialRun.startedAt }
      : undefined
  };
};
