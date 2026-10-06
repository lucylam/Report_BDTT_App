import { NextResponse } from "next/server";
import {
  createProfilesFromAccounts,
  getLoginUsername
} from "@/lib/accounts";
import { getAuthenticatedAccount, isUuid } from "@/lib/api/session";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import {
  getActiveBdttTrialRun,
  saveBdttTrialTaskBackup
} from "@/lib/api/demoMode";
import { writeBdttTaskEvent, type BdttTaskEventType } from "@/lib/api/taskEvents";
import {
  getLeaderTaskLocations,
  getLeaderTaskSpecialties,
  getMissingLeaderTaskCreateFields,
  getMissingLeaderTaskEditFields,
  inferLeaderTaskOrg,
  inferLeaderTaskSpecialty,
  type TaskSpecialtySource
} from "@/lib/leaderTaskCreate";
import {
  canManageBdttTasks,
  canViewProfile,
  hasFullOrgScope,
  isDataAdminAccount
} from "@/lib/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { requiresProgressRegressionConfirmation } from "@/lib/progress";
import { isPercentAllowedForMode } from "@/lib/progressMode";
import { resolveReportDateAtSubmission } from "@/lib/date";
import { resolveTaskReporterId } from "@/lib/taskReporter";
import { resolveCampaignAccount, resolveWritableCampaign, resolveWritableTaskCampaign } from "@/lib/api/campaigns";
import type { AuthAccount, OrgRole, Profile } from "@/types/domain";

export const runtime = "nodejs";

type LeaderAction = "create" | "edit" | "reassign" | "cancel" | "updateReport";

interface LeaderTaskBody {
  readonly action?: LeaderAction;
  readonly campaignId?: string;
  readonly campaignVersion?: number;
  readonly taskId?: string;
  readonly assigneeUsername?: string;
  readonly reporterUsername?: string;
  readonly cancelReason?: string;
  readonly reportDate?: string;
  readonly percent?: number;
  readonly note?: string;
  readonly confirmProgressRegression?: boolean;
  readonly task?: {
    readonly taskName?: string;
    readonly wo?: string;
    readonly tagname?: string;
    readonly donVi?: string;
    readonly section?: string;
    readonly duration?: string;
    readonly priority?: number;
    readonly startDate?: string;
    readonly finishDate?: string;
    readonly progressMode?: "continuous" | "binary";
    readonly specialtyGroup?: string;
  };
}

interface DbProfile {
  readonly id: string;
  readonly username: string | null;
  readonly email: string | null;
  readonly employee_code: string | null;
  readonly full_name: string | null;
  readonly resource_name: string | null;
  readonly role: string | null;
  readonly org_group: string | null;
  readonly subgroup: string | null;
  readonly org_role: string | null;
}

interface DbCampaignMemberLink {
  readonly id: string;
  readonly profile_id: string | null;
  readonly resource_name: string | null;
  readonly group_id: string | null;
  readonly subgroup_id: string | null;
  readonly role_code: string;
}

interface DbTask {
  readonly id: string;
  readonly task_name: string | null;
  readonly wo: string | null;
  readonly tagname: string | null;
  readonly don_vi: string | null;
  readonly section: string | null;
  readonly duration: string | null;
  readonly priority: number | null;
  readonly start_date: string | null;
  readonly finish_date: string | null;
  readonly assigned_to: string | null;
  readonly reporter_id: string | null;
  readonly resource_name: string | null;
  readonly nhom: string | null;
  readonly nhom_truong: string | null;
  readonly task_source: "plan" | "ad_hoc" | null;
  readonly is_cancelled: boolean | null;
  readonly progress_mode?: "continuous" | "binary" | null;
}

interface DbTaskSpecialtySource {
  readonly assigned_to: string | null;
  readonly resource_name: string | null;
  readonly nhom: string | null;
  readonly task_source: "plan" | "ad_hoc" | null;
}

interface DbTaskSpecialtyOption {
  readonly id: string;
  readonly nhom: string | null;
  readonly task_source: "plan" | "ad_hoc" | null;
}

interface TeamMember {
  readonly account: AuthAccount;
  readonly profile: Profile;
  readonly db: DbProfile;
}

interface DbTaskLocation {
  readonly id: string;
  readonly don_vi: string | null;
  readonly section: string | null;
}

const normalizeText = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const normalizeComparable = (value: unknown): string =>
  normalizeText(value).replace(/\s+/g, " ").toLocaleLowerCase("vi");

const toErrorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

const isDateText = (value: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

const isPriority = (value: unknown): value is 1 | 2 | 3 =>
  value === 1 || value === 2 || value === 3;

const buildTeamMembers = (
  dbProfiles: readonly DbProfile[]
): TeamMember[] => {
  const accounts: AuthAccount[] = dbProfiles.flatMap((dbProfile) => {
    const username = getLoginUsername(dbProfile.username ?? "");
    if (!username) return [];
    const orgRole = (dbProfile.org_role ?? "member") as OrgRole;
    const managementRole = !["member", "placeholder"].includes(orgRole);
    return [{
      id: dbProfile.id,
      username,
      email: dbProfile.email?.trim() || `${username}@bdtt.local`,
      employeeCode: dbProfile.employee_code?.trim() || username.toUpperCase(),
      fullName: dbProfile.full_name?.trim() || username,
      resourceName: dbProfile.resource_name?.trim() || dbProfile.full_name?.trim() || username,
      role: managementRole ? "admin" : "worker",
      orgGroup: dbProfile.org_group?.trim() || "",
      subgroup: dbProfile.subgroup?.trim() || "",
      orgRole,
      orgTitle: orgRole,
      orgAssignment: "",
      managedGroups: [],
      managedSubgroups: [],
      isPlaceholder: orgRole === "placeholder",
      canLogin: true,
      password: "",
      mustChangePassword: false
    }];
  });
  const profiles = createProfilesFromAccounts(accounts);
  const profileByUsername = new Map(
    profiles.map((profile) => [getLoginUsername(profile.username), profile])
  );
  const accountByUsername = new Map(
    accounts.map((account) => [getLoginUsername(account.username), account])
  );

  return dbProfiles.flatMap((dbProfile) => {
    const username = getLoginUsername(dbProfile.username ?? "");
    const account = accountByUsername.get(username);
    const profile = profileByUsername.get(username);
    return account && profile ? [{ account, profile, db: dbProfile }] : [];
  });
};

const findMember = (
  members: readonly TeamMember[],
  username: unknown
): TeamMember | null => {
  const normalizedUsername = getLoginUsername(normalizeText(username));
  return (
    members.find(
      (member) => getLoginUsername(member.account.username) === normalizedUsername
    ) ?? null
  );
};

const resolveTeamReporter = (
  assignee: TeamMember | null,
  members: readonly TeamMember[]
): TeamMember | null => {
  if (!assignee) return null;
  const reporterId = resolveTaskReporterId(
    assignee.db.id,
    members.map((member) => ({
      id: member.db.id,
      orgGroup: member.profile.orgGroup,
      subgroup: member.profile.subgroup,
      orgRole: member.profile.orgRole
    }))
  );
  return members.find((member) => member.db.id === reporterId) ?? assignee;
};

const canManageMember = (manager: AuthAccount, member: TeamMember): boolean =>
  canViewProfile(manager, member.profile);

const canManageTask = (
  manager: AuthAccount,
  task: DbTask,
  members: readonly TeamMember[]
): boolean => {
  if (hasFullOrgScope(manager)) return true;
  const responsibleIds = [task.assigned_to, task.reporter_id].filter(Boolean);
  if (
    responsibleIds.some((profileId) => {
      const member = members.find((item) => item.db.id === profileId);
      return member ? canManageMember(manager, member) : false;
    })
  ) {
    return true;
  }

  return [manager.fullName, manager.resourceName].some(
    (name) =>
      normalizeComparable(name) &&
      normalizeComparable(name) === normalizeComparable(task.nhom_truong)
  );
};

const getTask = async (
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>,
  taskId: string
): Promise<{ readonly task: DbTask | null; readonly error: string | null }> => {
  if (!isUuid(taskId)) return { task: null, error: "Mã task không hợp lệ." };
  const { data, error } = await supabase
    .from("tasks")
    .select("id, task_name, wo, tagname, nhom, don_vi, section, duration, priority, start_date, finish_date, assigned_to, reporter_id, resource_name, nhom_truong, task_source, is_cancelled, progress_mode")
    .eq("id", taskId)
    .maybeSingle();
  return {
    task: (data as DbTask | null) ?? null,
    error: error?.message ?? null
  };
};

const writeEvent = async (
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>,
  taskId: string,
  eventType: BdttTaskEventType,
  actorId: string,
  details: Record<string, unknown>,
  trialRunId: string | null
): Promise<void> => {
  const error = await writeBdttTaskEvent(supabase, {
    taskId,
    eventType,
    actorId,
    details,
    trialRunId
  });
  if (error) console.error("[api/tasks/leader.writeEvent]", error);
};

const notifyProfiles = async (
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>,
  recipientIds: readonly (string | null | undefined)[],
  actorId: string,
  taskId: string,
  eventType: string,
  title: string,
  message: string,
  campaignId: string,
  trialRunId: string | null
): Promise<void> => {
  const recipients = Array.from(
    new Set(recipientIds.filter((id): id is string => Boolean(id) && id !== actorId))
  );
  if (recipients.length === 0) return;
  const { error } = await supabase.from("app_notifications").insert(
    recipients.map((recipientId) => ({
      recipient_id: recipientId,
      module: "bdtt",
      event_type: eventType,
      entity_id: taskId,
      href: `/worker?task=${taskId}`,
      title,
      message,
      campaign_id: campaignId,
      trial_run_id: trialRunId
    }))
  );
  if (error) console.error("[api/tasks/leader.notifyProfiles]", error.message);
};

const listKnownLocations = async (
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>,
  trialRunId: string | null,
  campaignId: string
): Promise<{ readonly locations: ReturnType<typeof getLeaderTaskLocations>; readonly error: string | null }> => {
  const rows: DbTaskLocation[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    let query = supabase
      .from("tasks")
      .select("id, don_vi, section")
      .eq("campaign_id", campaignId)
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    query = trialRunId
      ? query.or(`trial_run_id.is.null,trial_run_id.eq.${trialRunId}`)
      : query.is("trial_run_id", null);
    const { data, error } = await query;
    if (error) return { locations: [], error: error.message };
    rows.push(...((data ?? []) as DbTaskLocation[]));
    if (!data || data.length < pageSize) break;
  }
  return {
    locations: getLeaderTaskLocations(rows.map((row) => ({
      donVi: row.don_vi ?? "",
      section: row.section ?? ""
    }))),
    error: null
  };
};

const listKnownSpecialties = async (
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>,
  trialRunId: string | null,
  campaignId: string
): Promise<{ readonly specialties: readonly string[]; readonly error: string | null }> => {
  const rows: DbTaskSpecialtyOption[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    let query = supabase
      .from("tasks")
      .select("id, nhom, task_source")
      .eq("campaign_id", campaignId)
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    query = trialRunId
      ? query.or(`trial_run_id.is.null,trial_run_id.eq.${trialRunId}`)
      : query.is("trial_run_id", null);
    const { data, error } = await query;
    if (error) return { specialties: [], error: error.message };
    rows.push(...((data ?? []) as DbTaskSpecialtyOption[]));
    if (!data || data.length < pageSize) break;
  }
  return {
    specialties: getLeaderTaskSpecialties(rows.map((row) => ({
      assignedTo: null,
      resourceName: "",
      nhom: normalizeText(row.nhom),
      taskSource: row.task_source === "ad_hoc" ? "ad_hoc" : "plan"
    }))),
    error: null
  };
};

const getMemberSpecialtyGroup = async (
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>,
  member: TeamMember,
  trialRunId: string | null,
  campaignId: string
): Promise<{ readonly specialty: string | null; readonly error: string | null }> => {
  let query = supabase
    .from("tasks")
    .select("assigned_to, resource_name, nhom, task_source")
    .eq("campaign_id", campaignId)
    .eq("assigned_to", member.db.id);
  query = trialRunId
    ? query.or(`trial_run_id.is.null,trial_run_id.eq.${trialRunId}`)
    : query.is("trial_run_id", null);
  const { data, error } = await query;
  if (error) return { specialty: null, error: error.message };

  const tasks: TaskSpecialtySource[] = ((data ?? []) as DbTaskSpecialtySource[]).map(
    (task) => ({
      assignedTo: task.assigned_to,
      resourceName: normalizeText(task.resource_name),
      nhom: normalizeText(task.nhom),
      taskSource: task.task_source === "ad_hoc" ? "ad_hoc" : "plan"
    })
  );
  return {
    specialty: inferLeaderTaskSpecialty({
      assigneeId: member.db.id,
      assigneeResourceName: member.db.resource_name || member.account.resourceName,
      orgGroup: member.profile.orgGroup,
      tasks
    }),
    error: null
  };
};

export const GET = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) {
    return toErrorResponse(forbiddenOriginMessage, 403);
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) return toErrorResponse("Chưa cấu hình Supabase server cho quản lý task.", 503);
  const auth = await getAuthenticatedAccount(request, supabase);
  if (!auth.ok) return toErrorResponse(auth.error, auth.status);
  let campaign;
  try {
    campaign = await resolveWritableCampaign({
      supabase,
      account: auth.account,
      campaignId: new URL(request.url).searchParams.get("campaignId")
    });
  } catch (error) {
    return toErrorResponse(error instanceof Error ? error.message : "Campaign khÃ´ng há»£p lá»‡.", Number((error as { status?: number }).status) || 409);
  }
  let campaignAccount;
  try {
    campaignAccount = await resolveCampaignAccount({
      supabase,
      campaignId: campaign.id,
      profileId: auth.profile.id,
      account: auth.account
    });
  } catch (error) {
    return toErrorResponse(error instanceof Error ? error.message : "Không kiểm tra được quyền campaign.", Number((error as { status?: number }).status) || 403);
  }
  if (!canManageBdttTasks(campaignAccount)) {
    return toErrorResponse("Không có quyền xem dữ liệu tạo task.", 403);
  }
  const trialRun = await getActiveBdttTrialRun(supabase, campaign.id);
  const { locations, error } = await listKnownLocations(supabase, trialRun?.id ?? null, campaign.id);
  if (error) return toErrorResponse(error, 500);
  return NextResponse.json({ ok: true, locations });
};

export const POST = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) {
    return toErrorResponse(forbiddenOriginMessage, 403);
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return toErrorResponse("Chưa cấu hình Supabase server cho quản lý task.", 503);
  }

  const auth = await getAuthenticatedAccount(request, supabase);
  if (!auth.ok) return toErrorResponse(auth.error, auth.status);

  const body = (await request.json()) as LeaderTaskBody;
  const action = body.action;
  if (!action || !["create", "edit", "reassign", "cancel", "updateReport"].includes(action)) {
    return toErrorResponse("Thiếu hoặc sai thao tác quản lý task.", 400);
  }
  if (action === "edit" && !isDataAdminAccount(auth.account)) {
    return toErrorResponse("Chỉ admin vinhlpp được sửa dữ liệu hạng mục.", 403);
  }
  let campaign;
  try {
    campaign = await resolveWritableCampaign({
      supabase,
      account: auth.account,
      campaignId: body.campaignId,
      expectedVersion: body.campaignVersion
    });
  } catch (error) {
    return toErrorResponse(error instanceof Error ? error.message : "Campaign không hợp lệ.", Number((error as { status?: number }).status) || 409);
  }
  let campaignAccount;
  try {
    campaignAccount = await resolveCampaignAccount({
      supabase,
      campaignId: campaign.id,
      profileId: auth.profile.id,
      account: auth.account
    });
  } catch (error) {
    return toErrorResponse(error instanceof Error ? error.message : "Không kiểm tra được quyền campaign.", Number((error as { status?: number }).status) || 403);
  }
  if (!canManageBdttTasks(campaignAccount)) {
    return toErrorResponse("Chỉ nhóm trưởng hoặc cấp quản lý cao hơn được quản lý task.", 403);
  }
  const trialRun = await getActiveBdttTrialRun(supabase, campaign.id);
  const trialRunId = trialRun?.id ?? null;

  const [profilesResult, membershipsResult, groupsResult, subgroupsResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, username, email, employee_code, full_name, resource_name, role, org_group, subgroup, org_role")
      .eq("is_active", true),
    supabase
      .from("bdtt_campaign_members")
      .select("id, profile_id, resource_name, group_id, subgroup_id, role_code")
      .eq("campaign_id", campaign.id)
      .eq("is_active", true)
      .not("profile_id", "is", null),
    supabase.from("bdtt_campaign_groups").select("id, name").eq("campaign_id", campaign.id),
    supabase.from("bdtt_campaign_subgroups").select("id, name").eq("campaign_id", campaign.id)
  ]);
  const profileError = profilesResult.error ?? membershipsResult.error ?? groupsResult.error ?? subgroupsResult.error;
  if (profileError) return toErrorResponse(profileError.message, 500);
  const globalProfilesById = new Map(
    ((profilesResult.data ?? []) as DbProfile[]).map((profile) => [profile.id, profile])
  );
  const groupNameById = new Map((groupsResult.data ?? []).map((row) => [String(row.id), String(row.name)]));
  const subgroupNameById = new Map((subgroupsResult.data ?? []).map((row) => [String(row.id), String(row.name)]));
  const campaignProfiles = ((membershipsResult.data ?? []) as DbCampaignMemberLink[]).flatMap((membership) => {
    const profile = membership.profile_id ? globalProfilesById.get(membership.profile_id) : null;
    if (!profile) return [];
    return [{
      ...profile,
      resource_name: membership.resource_name || profile.resource_name,
      org_group: membership.group_id ? groupNameById.get(membership.group_id) ?? null : null,
      subgroup: membership.subgroup_id ? subgroupNameById.get(membership.subgroup_id) ?? null : null,
      org_role: membership.role_code
    } satisfies DbProfile];
  });
  const membershipIdByProfileId = new Map(
    ((membershipsResult.data ?? []) as DbCampaignMemberLink[])
      .filter((membership) => Boolean(membership.profile_id))
      .map((membership) => [String(membership.profile_id), membership.id])
  );
  const members = buildTeamMembers(campaignProfiles);
  const assignee = findMember(members, body.assigneeUsername);
  const reporter = resolveTeamReporter(assignee, members);

  if (action === "create") {
    const taskInput = body.task;
    const taskName = normalizeText(taskInput?.taskName);
    const tagname = normalizeText(taskInput?.tagname);
    const wo = normalizeText(taskInput?.wo);
    const donVi = normalizeText(taskInput?.donVi);
    const section = normalizeText(taskInput?.section);
    const startDate = normalizeText(taskInput?.startDate);
    const finishDate = normalizeText(taskInput?.finishDate);
    const requestedSpecialty = normalizeText(taskInput?.specialtyGroup);
    const missingFields = getMissingLeaderTaskCreateFields({
      taskName,
      tagname,
      wo,
      donVi,
      section,
      startDate,
      finishDate,
      priority: taskInput?.priority,
      progressMode: taskInput?.progressMode,
      specialtyGroup: requestedSpecialty,
      assigneeUsername: body.assigneeUsername,
      reporterUsername: reporter?.account.username
    });
    if (missingFields.length > 0) {
      return toErrorResponse(
        `Cần nhập hoặc chọn đầy đủ: ${missingFields.join(", ")}.`,
        400
      );
    }
    if (taskName.length < 3) {
      return toErrorResponse("Tên công việc cần có ít nhất 3 ký tự.", 400);
    }
    if (!assignee || !reporter) {
      return toErrorResponse("Cần chọn người thực hiện và người báo cáo hợp lệ.", 400);
    }
    if (!canManageMember(campaignAccount, assignee)) {
      return toErrorResponse("Không thể giao task cho người ngoài phạm vi phụ trách.", 403);
    }
    const taskOrg = inferLeaderTaskOrg(
      assignee.profile,
      reporter.profile,
      members.map((member) => member.profile)
    );
    if (!taskOrg?.leaderName) {
      return toErrorResponse("Không xác định được Nhóm và Nhóm trưởng từ người thực hiện, người báo cáo.", 400);
    }
    const specialtyResult = await listKnownSpecialties(supabase, trialRunId, campaign.id);
    if (specialtyResult.error) return toErrorResponse(specialtyResult.error, 500);
    const specialtyGroup = specialtyResult.specialties.find(
      (specialty) => normalizeComparable(specialty) === normalizeComparable(requestedSpecialty)
    );
    if (!specialtyGroup) {
      return toErrorResponse(
        "Nhóm chuyên môn phải được chọn trong danh sách hiện có.",
        400
      );
    }
    if (!isDateText(startDate) || !isDateText(finishDate)) {
      return toErrorResponse("Ngày bắt đầu hoặc ngày kết thúc không hợp lệ.", 400);
    }
    if (finishDate < startDate) {
      return toErrorResponse("Ngày kết thúc phải từ ngày bắt đầu trở đi.", 400);
    }

    const { locations, error: locationError } = await listKnownLocations(supabase, trialRunId, campaign.id);
    if (locationError) return toErrorResponse(locationError, 500);
    if (!locations.some((location) =>
      location.unit === donVi && location.sections.includes(section)
    )) {
      return toErrorResponse("Đơn vị chủ quản và Section phải là một cặp đã có trong dữ liệu.", 400);
    }

    let duplicateTaskQuery = supabase
      .from("tasks")
      .select("id")
      .eq("campaign_id", campaign.id)
      .ilike("wo", wo)
      .ilike("tagname", tagname)
      .limit(1);
    duplicateTaskQuery = trialRunId
      ? duplicateTaskQuery.eq("trial_run_id", trialRunId)
      : duplicateTaskQuery.is("trial_run_id", null);
    const { data: duplicateTask, error: duplicateTaskError } =
      await duplicateTaskQuery.maybeSingle();
    if (duplicateTaskError) return toErrorResponse(duplicateTaskError.message, 500);
    if (duplicateTask) {
      return toErrorResponse(
        `Cặp Tagname + WO “${tagname || "(trống)"} + ${wo}” đã tồn tại.`,
        409
      );
    }

    const { data: latestTask } = await supabase
      .from("tasks")
      .select("stt")
      .eq("campaign_id", campaign.id)
      .order("stt", { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextStt = Number((latestTask as { stt?: number | null } | null)?.stt ?? 0) + 1;
    const priority = taskInput?.priority;
    const progressMode = taskInput?.progressMode;
    if (!isPriority(priority) || (progressMode !== "continuous" && progressMode !== "binary")) {
      return toErrorResponse("Mức ưu tiên hoặc chế độ tiến độ không hợp lệ.", 400);
    }
    const now = new Date().toISOString();
    const { data: insertedTask, error } = await supabase
      .from("tasks")
      .insert({
        campaign_id: campaign.id,
        stt: nextStt,
        wo,
        tagname,
        task_name: taskName,
        nhom: specialtyGroup,
        don_vi: donVi,
        section,
        duration: normalizeText(taskInput?.duration),
        priority,
        start_date: startDate,
        finish_date: finishDate,
        resource_name: assignee.db.resource_name || assignee.account.resourceName,
        nhom_truong: taskOrg.leaderName,
        assigned_to: assignee.db.id,
        reporter_id: reporter.db.id,
        assigned_member_id: membershipIdByProfileId.get(assignee.db.id) ?? null,
        reporter_member_id: membershipIdByProfileId.get(reporter.db.id) ?? null,
        task_source: "ad_hoc",
        progress_mode: progressMode,
        created_by: auth.profile.id,
        updated_by: auth.profile.id,
        is_cancelled: false,
        cancel_reason: "",
        created_at: now,
        updated_at: now,
        trial_run_id: trialRunId
      })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") {
        return toErrorResponse(
          `Cặp Tagname + WO “${tagname || "(trống)"} + ${wo}” đã tồn tại.`,
          409
        );
      }
      return toErrorResponse(error.message, 500);
    }
    const taskId = (insertedTask as { id: string }).id;
    await writeEvent(supabase, taskId, "created_ad_hoc", auth.profile.id, {
      assignee_id: assignee.db.id,
      reporter_id: reporter.db.id,
      org_group: taskOrg.orgGroup,
      subgroup: taskOrg.subgroup,
      specialty_group: specialtyGroup
    }, trialRunId);
    await notifyProfiles(
      supabase,
      [assignee.db.id, reporter.db.id],
      auth.profile.id,
      taskId,
      "task_created",
      `Task phát sinh: ${tagname || wo}`,
      `${campaignAccount.fullName} đã giao task “${taskName}”.`,
      campaign.id,
      trialRunId
    );
    return NextResponse.json({ ok: true, taskId });
  }

  const taskId = normalizeText(body.taskId);
  const taskResult = await getTask(supabase, taskId);
  if (taskResult.error) return toErrorResponse(taskResult.error, 400);
  if (!taskResult.task) return toErrorResponse("Không tìm thấy task.", 404);
  try {
    await resolveWritableTaskCampaign({
      supabase,
      account: auth.account,
      taskId,
      requestedCampaignId: campaign.id,
      expectedVersion: body.campaignVersion
    });
  } catch (error) {
    return toErrorResponse(error instanceof Error ? error.message : "Task không thuộc campaign.", Number((error as { status?: number }).status) || 409);
  }
  if (!canManageTask(campaignAccount, taskResult.task, members)) {
    return toErrorResponse("Task không thuộc phạm vi nhóm phụ trách.", 403);
  }

  if (action === "edit") {
    const taskInput = body.task;
    const taskName = normalizeText(taskInput?.taskName);
    const tagname = normalizeText(taskInput?.tagname);
    const wo = normalizeText(taskInput?.wo);
    const donVi = normalizeText(taskInput?.donVi);
    const section = normalizeText(taskInput?.section);
    const duration = normalizeText(taskInput?.duration);
    const startDate = normalizeText(taskInput?.startDate);
    const finishDate = normalizeText(taskInput?.finishDate);
    const specialtyGroup = normalizeText(taskInput?.specialtyGroup);
    const priority = taskInput?.priority;
    const progressMode = taskInput?.progressMode;
    const missingFields = getMissingLeaderTaskEditFields({
      taskName,
      tagname,
      wo,
      donVi,
      section,
      priority,
      progressMode,
      specialtyGroup,
      startDate,
      finishDate
    });
    if (missingFields.length > 0) {
      return toErrorResponse(`Cần nhập hoặc chọn đầy đủ: ${missingFields.join(", ")}.`, 400);
    }
    if (taskName.length < 3) {
      return toErrorResponse("Tên công việc cần có ít nhất 3 ký tự.", 400);
    }
    if (!isDateText(startDate) || !isDateText(finishDate) || finishDate < startDate) {
      return toErrorResponse("Ngày bắt đầu/kết thúc không hợp lệ hoặc ngày kết thúc trước ngày bắt đầu.", 400);
    }

    const [{ locations, error: locationError }, specialtyResult] = await Promise.all([
      listKnownLocations(supabase, trialRunId, campaign.id),
      listKnownSpecialties(supabase, trialRunId, campaign.id)
    ]);
    if (locationError) return toErrorResponse(locationError, 500);
    if (specialtyResult.error) return toErrorResponse(specialtyResult.error, 500);
    if (!locations.some((location) => location.unit === donVi && location.sections.includes(section))) {
      return toErrorResponse("Đơn vị chủ quản và Section phải là một cặp đã có trong dữ liệu.", 400);
    }
    const specialtyIsKnown = specialtyResult.specialties.some(
      (specialty) => normalizeComparable(specialty) === normalizeComparable(specialtyGroup)
    );
    const specialtyIsUnchanged =
      normalizeComparable(taskResult.task.nhom) === normalizeComparable(specialtyGroup);
    if (!specialtyIsKnown && !specialtyIsUnchanged) {
      return toErrorResponse("Nhóm chuyên môn phải được chọn trong danh sách hiện có.", 400);
    }

    let duplicateTaskQuery = supabase
      .from("tasks")
      .select("id")
      .eq("campaign_id", campaign.id)
      .ilike("wo", wo)
      .ilike("tagname", tagname)
      .neq("id", taskId)
      .limit(1);
    duplicateTaskQuery = trialRunId
      ? duplicateTaskQuery.eq("trial_run_id", trialRunId)
      : duplicateTaskQuery.is("trial_run_id", null);
    const { data: duplicateTask, error: duplicateTaskError } = await duplicateTaskQuery.maybeSingle();
    if (duplicateTaskError) return toErrorResponse(duplicateTaskError.message, 500);
    if (duplicateTask) {
      return toErrorResponse(`Cặp Tagname + WO “${tagname || "(trống)"} + ${wo}” đã tồn tại.`, 409);
    }

    if (progressMode === "binary" && taskResult.task.progress_mode !== "binary") {
      const { data: intermediateProgress, error: progressError } = await supabase
        .from("progress")
        .select("id")
        .eq("task_id", taskId)
        .not("percent", "in", "(0,100)")
        .limit(1);
      if (progressError) return toErrorResponse(progressError.message, 500);
      if (intermediateProgress?.length) {
        return toErrorResponse("Hạng mục đã có tiến độ trung gian nên không thể đổi sang chế độ 0/100.", 409);
      }
    }

    const updatedTask = {
      task_name: taskName,
      wo,
      tagname,
      nhom: specialtyGroup,
      don_vi: donVi,
      section,
      duration,
      priority,
      start_date: startDate,
      finish_date: finishDate,
      progress_mode: progressMode,
      updated_by: auth.profile.id,
      updated_at: new Date().toISOString()
    };
    await saveBdttTrialTaskBackup(supabase, trialRunId, taskId);
    const { error } = await supabase.from("tasks").update(updatedTask).eq("id", taskId);
    if (error) {
      if (error.code === "23505") {
        return toErrorResponse(`Cặp Tagname + WO “${tagname || "(trống)"} + ${wo}” đã tồn tại.`, 409);
      }
      return toErrorResponse(error.message, 500);
    }
    await writeEvent(supabase, taskId, "task_updated", auth.profile.id, {
      previous_task: taskResult.task,
      updated_task: updatedTask
    }, trialRunId);
    await notifyProfiles(
      supabase,
      [taskResult.task.assigned_to, taskResult.task.reporter_id],
      auth.profile.id,
      taskId,
      "task_updated",
      "Dữ liệu WorkOrder đã được cập nhật",
      `${campaignAccount.fullName} đã sửa thông tin hạng mục “${taskName}”.`,
      campaign.id,
      trialRunId
    );
    return NextResponse.json({ ok: true, taskId });
  }

  if (action === "reassign") {
    if (!assignee || !reporter) {
      return toErrorResponse("Cần chọn người thực hiện và người báo cáo hợp lệ.", 400);
    }
    if (!canManageMember(campaignAccount, assignee)) {
      return toErrorResponse("Không thể phân công người ngoài phạm vi phụ trách.", 403);
    }
    if (taskResult.task.is_cancelled) {
      return toErrorResponse("Task đã hủy, không thể phân công lại.", 409);
    }

    let reassignedSpecialty: string | null = null;
    if (taskResult.task.task_source === "ad_hoc") {
      const specialtyResult = await getMemberSpecialtyGroup(
        supabase,
        assignee,
        trialRunId,
        campaign.id
      );
      if (specialtyResult.error) return toErrorResponse(specialtyResult.error, 500);
      if (!specialtyResult.specialty) {
        return toErrorResponse(
          "Không xác định được Nhóm chuyên môn từ các WO kế hoạch của người thực hiện.",
          400
        );
      }
      reassignedSpecialty = specialtyResult.specialty;
    }

    await saveBdttTrialTaskBackup(supabase, trialRunId, taskId);
    const { error } = await supabase
      .from("tasks")
      .update({
        assigned_to: assignee.db.id,
        reporter_id: reporter.db.id,
        assigned_member_id: membershipIdByProfileId.get(assignee.db.id) ?? null,
        reporter_member_id: membershipIdByProfileId.get(reporter.db.id) ?? null,
        resource_name: assignee.db.resource_name || assignee.account.resourceName,
        ...(reassignedSpecialty ? { nhom: reassignedSpecialty } : {}),
        updated_by: auth.profile.id,
        updated_at: new Date().toISOString()
      })
      .eq("id", taskId);
    if (error) return toErrorResponse(error.message, 500);
    await writeEvent(supabase, taskId, "reassigned", auth.profile.id, {
      previous_assignee_id: taskResult.task.assigned_to,
      previous_reporter_id: taskResult.task.reporter_id,
      assignee_id: assignee.db.id,
      reporter_id: reporter.db.id,
      previous_specialty_group: taskResult.task.nhom,
      specialty_group: reassignedSpecialty ?? taskResult.task.nhom
    }, trialRunId);
    await notifyProfiles(
      supabase,
      [
        taskResult.task.assigned_to,
        taskResult.task.reporter_id,
        assignee.db.id,
        reporter.db.id
      ],
      auth.profile.id,
      taskId,
      "task_reassigned",
      "Thay đổi phân công WorkOrder",
      `${campaignAccount.fullName} đã cập nhật người thực hiện hoặc người báo cáo.`,
      campaign.id,
      trialRunId
    );
    return NextResponse.json({ ok: true, taskId });
  }

  if (action === "cancel") {
    const cancelReason = normalizeText(body.cancelReason);
    if (cancelReason.length < 3) {
      return toErrorResponse("Lý do hủy phải có ít nhất 3 ký tự.", 400);
    }
    if (taskResult.task.is_cancelled) {
      return toErrorResponse("Task đã được hủy trước đó.", 409);
    }
    await saveBdttTrialTaskBackup(supabase, trialRunId, taskId);
    const { error } = await supabase
      .from("tasks")
      .update({
        is_cancelled: true,
        cancel_reason: cancelReason,
        updated_by: auth.profile.id,
        updated_at: new Date().toISOString()
      })
      .eq("id", taskId);
    if (error) return toErrorResponse(error.message, 500);
    await writeEvent(supabase, taskId, "cancelled", auth.profile.id, {
      reason: cancelReason
    }, trialRunId);
    await notifyProfiles(
      supabase,
      [taskResult.task.assigned_to, taskResult.task.reporter_id],
      auth.profile.id,
      taskId,
      "task_cancelled",
      "Task đã được hủy",
      `${campaignAccount.fullName}: ${cancelReason}`,
      campaign.id,
      trialRunId
    );
    return NextResponse.json({ ok: true, taskId });
  }

  const currentAssignee =
    members.find((member) => member.db.id === taskResult.task?.assigned_to) ?? null;
  const taskReporter = resolveTeamReporter(currentAssignee, members);
  if (!taskReporter) {
    return toErrorResponse("Người báo cáo không hợp lệ hoặc ngoài phạm vi phụ trách.", 403);
  }
  if (taskResult.task.is_cancelled) {
    return toErrorResponse("Task đã hủy, không thể cập nhật báo cáo.", 409);
  }
  const requestedReportDate = normalizeText(body.reportDate);
  if (
    !isDateText(requestedReportDate) ||
    !isPercentAllowedForMode(
      body.percent,
      taskResult.task.progress_mode === "binary" ? "binary" : "continuous"
    )
  ) {
    return toErrorResponse("Ngày báo cáo hoặc phần trăm tiến độ không hợp lệ.", 400);
  }
  const reportDate = resolveReportDateAtSubmission(requestedReportDate);

  const now = new Date().toISOString();
  await saveBdttTrialTaskBackup(supabase, trialRunId, taskId);
  let previousProgressQuery = supabase
    .from("progress")
    .select(
      "user_id, submitted_by, report_date, percent, note, photo_path, photo_paths, submitted_at"
    )
    .eq("task_id", taskId)
    .lte("report_date", reportDate)
    .order("report_date", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(1);
  previousProgressQuery = trialRunId
    ? previousProgressQuery.eq("trial_run_id", trialRunId)
    : previousProgressQuery.is("trial_run_id", null);
  const { data: previousRows, error: previousError } = await previousProgressQuery;
  if (previousError) return toErrorResponse(previousError.message, 500);
  const previous = (previousRows?.[0] ?? null) as {
    user_id?: string;
    percent?: number;
    photo_path?: string | null;
    photo_paths?: string[] | null;
  } | null;
  if (
    requiresProgressRegressionConfirmation(
      previous?.percent,
      body.percent,
      ["percent"]
    ) &&
    body.confirmProgressRegression !== true
  ) {
    return NextResponse.json(
      {
        ok: false,
        code: "PROGRESS_REGRESSION_CONFIRMATION_REQUIRED",
        error: `Tiến độ đang là ${previous?.percent}%. Cần xác nhận riêng trước khi giảm xuống ${body.percent}%.`,
        previousPercent: previous?.percent,
        requestedPercent: body.percent
      },
      { status: 409 }
    );
  }
  const photoPaths = Array.from(
    new Set([...(previous?.photo_paths ?? []), previous?.photo_path ?? ""].filter(Boolean))
  ).slice(0, 5);
  const { error: progressError } = await supabase.from("progress").upsert(
    {
      campaign_id: campaign.id,
      task_id: taskId,
      user_id: taskReporter.db.id,
      reporter_member_id: membershipIdByProfileId.get(taskReporter.db.id) ?? null,
      report_date: reportDate,
      percent: body.percent,
      note: normalizeText(body.note),
      photo_path: photoPaths[0] || null,
      photo_paths: photoPaths,
      submitted_by: auth.profile.id,
      submitted_at: now,
      updated_at: now,
      trial_run_id: trialRunId
    },
    { onConflict: "campaign_id,task_id,user_id,report_date,trial_run_id" }
  );
  if (progressError) return toErrorResponse(progressError.message, 500);

  const { error: taskUpdateError } = await supabase
    .from("tasks")
    .update({
      reporter_id: taskReporter.db.id,
      updated_by: auth.profile.id,
      updated_at: now
    })
    .eq("id", taskId);
  if (taskUpdateError) return toErrorResponse(taskUpdateError.message, 500);

  await writeEvent(supabase, taskId, "report_updated", auth.profile.id, {
    previous_reports: previousRows ?? [],
    reporter_id: taskReporter.db.id,
    submitted_by: auth.profile.id,
    report_date: reportDate,
    percent: body.percent,
    note: normalizeText(body.note),
    photo_paths: photoPaths,
    progress_regression_confirmed: body.confirmProgressRegression === true
  }, trialRunId);
  await notifyProfiles(
    supabase,
    [taskResult.task.assigned_to, taskReporter.db.id],
    auth.profile.id,
    taskId,
    "task_report_updated",
    "Báo cáo WorkOrder đã được cập nhật",
    `${campaignAccount.fullName} đã cập nhật báo cáo ngày ${reportDate} ở mức ${body.percent}%.`,
    campaign.id,
    trialRunId
  );
  return NextResponse.json({ ok: true, taskId, reportDate });
};
