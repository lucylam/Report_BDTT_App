import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import {
  applyAccountProfileOverrides,
  applyAccountPasswordRequirements,
  createProfilesFromAccounts,
  createSeedAccounts,
  getLoginUsername
} from "@/lib/accounts";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import {
  getRequestedCampaignId,
  loadCampaignData,
  type CampaignData
} from "@/lib/api/campaigns";
import { getActiveBdttTrialRun } from "@/lib/api/demoMode";
import { getCampaignScopedAppData } from "@/lib/api/campaignScope";
import { fetchAllPages } from "@/lib/api/fetchAllPages";
import { getAuthenticatedAccount } from "@/lib/api/session";
import { isDataAdminAccount } from "@/lib/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  AppData,
  AuthAccount,
  OrgRole,
  ProgressPercent,
  ProgressRecord,
  Profile,
  Task
} from "@/types/domain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DB_PAGE_SIZE = 1000;
const BASE_TASK_COLUMNS = [
  "id",
  "campaign_id",
  "assigned_member_id",
  "reporter_member_id",
  "stt",
  "wo",
  "tagname",
  "task_name",
  "nhom",
  "don_vi",
  "section",
  "duration",
  "priority",
  "start_date",
  "finish_date",
  "resource_name",
  "nhom_truong",
  "assigned_to",
  "is_cancelled",
  "cancel_reason"
] as const;
const LEADER_TASK_COLUMNS = [
  "reporter_id",
  "task_source",
  "progress_mode",
  "created_by",
  "updated_by"
] as const;
const TRIAL_COLUMN = "trial_run_id";

interface DbProfile {
  readonly id: string;
  readonly username: string | null;
  readonly email?: string | null;
  readonly employee_code?: string | null;
  readonly full_name?: string | null;
  readonly resource_name: string | null;
  readonly must_change_password: boolean | null;
  readonly password_hash: string | null;
  readonly role: AuthAccount["role"] | null;
  readonly is_active?: boolean | null;
  readonly org_group?: string | null;
  readonly subgroup?: string | null;
  readonly org_role?: string | null;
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
  readonly reporter_id?: string | null;
  readonly task_source?: "plan" | "ad_hoc" | null;
  readonly progress_mode?: "continuous" | "binary" | null;
  readonly created_by?: string | null;
  readonly updated_by?: string | null;
  readonly is_cancelled: boolean | null;
  readonly cancel_reason: string | null;
  readonly trial_run_id?: string | null;
}

interface DbProgress {
  readonly campaign_id: string;
  readonly reporter_member_id: string | null;
  readonly task_id: string | null;
  readonly user_id: string | null;
  readonly report_date: string | null;
  readonly percent: number | null;
  readonly note: string | null;
  readonly photo_path: string | null;
  readonly photo_paths?: string[] | null;
  readonly submitted_at: string | null;
  readonly submitted_by?: string | null;
  readonly trial_run_id?: string | null;
}

interface DbImportBatch {
  readonly id: string;
  readonly file_name: string;
  readonly imported_at: string;
  readonly row_count: number | null;
}

const normalizeText = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const normalizeResourceName = (value: string): string =>
  value.trim().replace(/\s+/g, " ").toUpperCase();

const getResourceNameSuffix = (value: string): string => {
  const parts = value.split("_");
  return normalizeResourceName(parts[parts.length - 1] ?? value);
};

const isProgressPercent = (value: unknown): value is ProgressPercent =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= 100;

const toPriority = (value: number | null): Task["priority"] => {
  if (value === 1 || value === 2 || value === 3) return value;
  return 3;
};

const toErrorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

const sanitizeAccounts = (
  accounts: readonly AuthAccount[],
  visibleProfileIds: ReadonlySet<string>
): AuthAccount[] =>
  accounts
    .filter((account) => visibleProfileIds.has(account.id))
    .map((account) => ({
      id: account.id,
      username: account.username,
      email: account.email,
      employeeCode: account.employeeCode,
      fullName: account.fullName,
      resourceName: account.resourceName,
      role: account.role,
      orgGroup: account.orgGroup,
      subgroup: account.subgroup,
      orgRole: account.orgRole,
      orgTitle: account.orgTitle,
      orgAssignment: account.orgAssignment,
      managedGroups: account.managedGroups,
      managedSubgroups: account.managedSubgroups,
      isPlaceholder: account.isPlaceholder,
      canLogin: account.canLogin,
      mustChangePassword: account.mustChangePassword
    }));

const listProfiles = async (
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>
): Promise<{ readonly data: DbProfile[]; readonly error: string | null }> => {
  const baseColumns = [
    "id",
    "username",
    "email",
    "employee_code",
    "full_name",
    "resource_name",
    "must_change_password",
    "password_hash",
    "role",
    "is_active"
  ];
  const orgColumns = ["org_group", "subgroup", "org_role"];
  const result = await supabase
    .from("profiles")
    .select([...baseColumns, ...orgColumns].join(", "));

  if (
    result.error &&
    orgColumns.some((column) =>
      result.error?.message.toLowerCase().includes(column)
    )
  ) {
    const fallback = await supabase.from("profiles").select(baseColumns.join(", "));
    return fallback.error
      ? { data: [], error: fallback.error.message }
      : { data: (fallback.data ?? []) as unknown as DbProfile[], error: null };
  }

  return result.error
    ? { data: [], error: result.error.message }
    : { data: (result.data ?? []) as unknown as DbProfile[], error: null };
};

const ORG_ROLES = new Set<OrgRole>([
  "toTruong",
  "nhomTruong",
  "nhomPho",
  "pnt",
  "member",
  "supervisor",
  "placeholder"
]);

const createProfileBackedAccounts = (
  profiles: readonly DbProfile[],
  existingAccounts: readonly AuthAccount[]
): AuthAccount[] => {
  const existingUsernames = new Set(
    existingAccounts.map((account) => getLoginUsername(account.username))
  );

  return profiles.flatMap((profile) => {
    const username = getLoginUsername(normalizeText(profile.username));
    if (!username || existingUsernames.has(username) || profile.is_active === false) {
      return [];
    }

    const orgRole = ORG_ROLES.has(profile.org_role as OrgRole)
      ? profile.org_role as OrgRole
      : "member";
    const isManagementRole = !["member", "placeholder"].includes(orgRole);

    return [{
      id: profile.id,
      username,
      email: normalizeText(profile.email) || `${username}@bdtt.local`,
      employeeCode: normalizeText(profile.employee_code) || username.toUpperCase(),
      fullName: normalizeText(profile.full_name) || username,
      resourceName:
        normalizeText(profile.resource_name) ||
        normalizeText(profile.full_name) ||
        username,
      role: profile.role === "admin" || isManagementRole ? "admin" as const : "worker" as const,
      orgGroup: normalizeText(profile.org_group),
      subgroup: normalizeText(profile.subgroup),
      orgRole,
      orgTitle: orgRole,
      orgAssignment: "",
      managedGroups: [],
      managedSubgroups: [],
      isPlaceholder: orgRole === "placeholder",
      canLogin: orgRole !== "placeholder",
      password: "",
      mustChangePassword:
        Boolean(profile.must_change_password) || !normalizeText(profile.password_hash)
    }];
  });
};

const listTasks = async (
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>,
  campaignId: string,
  trialRunId: string | null
): Promise<{ readonly data: DbTask[]; readonly error: string | null }> => {
  let supportsLeaderColumns = true;

  while (true) {
    const columns = [
      ...BASE_TASK_COLUMNS,
      ...(supportsLeaderColumns ? LEADER_TASK_COLUMNS : []),
      TRIAL_COLUMN
    ].join(", ");
    const { rows, error } = await fetchAllPages(DB_PAGE_SIZE, (from, to, withCount) => {
      let query = supabase
        .from("tasks")
        .select(columns, withCount ? { count: "exact" } : undefined)
        .order("stt", { ascending: true })
        .order("id", { ascending: true });
      query = query.eq("campaign_id", campaignId);
      query = trialRunId
        ? query.or(`trial_run_id.is.null,trial_run_id.eq.${trialRunId}`)
        : query.is("trial_run_id", null);
      return query.range(from, to);
    });

    if (
      error &&
      supportsLeaderColumns &&
      LEADER_TASK_COLUMNS.some((column) =>
        error.message.toLowerCase().includes(column)
      )
    ) {
      supportsLeaderColumns = false;
      continue;
    }
    if (error) return { data: [], error: error.message };
    return { data: rows as DbTask[], error: null };
  }
};

const listProgress = async (
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>,
  campaignId: string,
  trialRunId: string | null
): Promise<{ readonly data: DbProgress[]; readonly error: string | null }> => {
  let columnMode: "full" | "photos" | "legacy" = "full";

  while (true) {
    const columns =
      columnMode === "full"
        ? "campaign_id, reporter_member_id, task_id, user_id, report_date, percent, note, photo_path, photo_paths, submitted_at, submitted_by, trial_run_id"
        : columnMode === "photos"
          ? "campaign_id, reporter_member_id, task_id, user_id, report_date, percent, note, photo_path, photo_paths, submitted_at, trial_run_id"
          : "campaign_id, reporter_member_id, task_id, user_id, report_date, percent, note, photo_path, submitted_at, trial_run_id";
    const { rows, error } = await fetchAllPages(DB_PAGE_SIZE, (from, to, withCount) => {
      let query = supabase
        .from("progress")
        .select(columns, withCount ? { count: "exact" } : undefined)
        .order("submitted_at", { ascending: false })
        .order("report_date", { ascending: false })
        .order("task_id", { ascending: true })
        .order("user_id", { ascending: true });
      query = query.eq("campaign_id", campaignId);
      query = trialRunId
        ? query.or(`trial_run_id.is.null,trial_run_id.eq.${trialRunId}`)
        : query.is("trial_run_id", null);
      return query.range(from, to);
    });

    if (error && columnMode === "full" && error.message.toLowerCase().includes("submitted_by")) {
      columnMode = "photos";
      continue;
    }
    if (error && columnMode !== "legacy" && error.message.toLowerCase().includes("photo_paths")) {
      columnMode = "legacy";
      continue;
    }
    if (error) return { data: [], error: error.message };
    return { data: rows as DbProgress[], error: null };
  }
};

const findProfileByResourceName = (
  profiles: readonly Profile[],
  resourceName: string
): Profile | null => {
  const normalizedResource = normalizeResourceName(resourceName);
  const resourceSuffix = getResourceNameSuffix(resourceName);
  return (
    profiles.find((profile) => {
      const profileResource = normalizeResourceName(profile.resourceName);
      return (
        profileResource === normalizedResource ||
        profileResource === resourceSuffix ||
        normalizedResource.endsWith(`_${profileResource}`)
      );
    }) ?? null
  );
};

const createDbProfileMap = (
  dbProfiles: readonly DbProfile[],
  profiles: readonly Profile[]
): Map<string, string> => {
  const byUsername = new Map(
    profiles.map((profile) => [profile.username.toLowerCase(), profile])
  );
  const result = new Map<string, string>();

  dbProfiles.forEach((dbProfile) => {
    const byUser =
      dbProfile.username ? byUsername.get(dbProfile.username.toLowerCase()) : null;
    const byResource = findProfileByResourceName(
      profiles,
      normalizeText(dbProfile.resource_name)
    );
    const localProfile = byUser ?? byResource;
    if (localProfile) result.set(dbProfile.id, localProfile.id);
  });

  return result;
};

const applyCampaignOrganization = (
  accounts: readonly AuthAccount[],
  dbProfiles: readonly DbProfile[],
  campaignData: CampaignData
): {
  readonly accounts: AuthAccount[];
  readonly placeholderProfiles: Profile[];
  readonly memberIdToLocalId: Map<string, string>;
} => {
  const usernameByProfileId = new Map(
    dbProfiles
      .filter((profile) => Boolean(profile.username))
      .map((profile) => [profile.id, normalizeText(profile.username).toLowerCase()])
  );
  const groupById = new Map(campaignData.groups.map((group) => [group.id, group]));
  const subgroupById = new Map(campaignData.subgroups.map((subgroup) => [subgroup.id, subgroup]));
  const memberByUsername = new Map(
    campaignData.members
      .map((member) => {
        const username = member.profileId
          ? usernameByProfileId.get(member.profileId)
          : member.username?.toLowerCase();
        return username ? [username, member] as const : null;
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
  );
  const memberIdToLocalId = new Map<string, string>();
  const nextAccounts = accounts.map((account) => {
    const member = memberByUsername.get(account.username.toLowerCase());
    if (!member) return account;
    memberIdToLocalId.set(member.id, account.id);
    const group = member.groupId ? groupById.get(member.groupId) : undefined;
    const subgroup = member.subgroupId ? subgroupById.get(member.subgroupId) : undefined;
    const managedGroups = member.managedGroupIds
      .map((id) => groupById.get(id)?.name)
      .filter((name): name is string => Boolean(name));
    const managedSubgroups = member.managedSubgroupIds
      .map((id) => {
        const scopedSubgroup = subgroupById.get(id);
        const scopedGroup = scopedSubgroup ? groupById.get(scopedSubgroup.groupId) : undefined;
        return scopedSubgroup && scopedGroup
          ? `${scopedGroup.name}::${scopedSubgroup.code}`
          : null;
      })
      .filter((scope): scope is string => Boolean(scope));
    const managementRole = !["member", "placeholder"].includes(member.roleCode);
    return {
      ...account,
      employeeCode: member.employeeCode || account.employeeCode,
      fullName: member.fullName || account.fullName,
      resourceName: member.resourceName || account.resourceName,
      role: isDataAdminAccount(account) || managementRole ? "admin" as const : "worker" as const,
      orgGroup: group?.name ?? "",
      subgroup: subgroup?.code ?? "",
      orgRole: member.roleCode,
      orgTitle: member.title || account.orgTitle,
      orgAssignment: member.assignment || account.orgAssignment,
      managedGroups,
      managedSubgroups,
      isPlaceholder: member.roleCode === "placeholder",
      canLogin: member.isActive && Boolean(member.profileId)
    };
  });

  const linkedMemberIds = new Set(memberIdToLocalId.keys());
  const placeholderProfiles: Profile[] = campaignData.members
    .filter((member) => !linkedMemberIds.has(member.id))
    .map((member) => {
      const localId = `campaign-member-${member.id}`;
      memberIdToLocalId.set(member.id, localId);
      const group = member.groupId ? groupById.get(member.groupId) : undefined;
      const subgroup = member.subgroupId ? subgroupById.get(member.subgroupId) : undefined;
      return {
        id: localId,
        email: member.email ?? "",
        username: member.username ?? localId,
        employeeCode: member.employeeCode,
        fullName: member.fullName,
        resourceName: member.resourceName,
        nhom: subgroup?.code ?? group?.name ?? "",
        nhomTruong: "",
        role: "worker",
        orgGroup: group?.name ?? "",
        subgroup: subgroup?.code ?? "",
        orgRole: member.roleCode,
        orgTitle: member.title,
        orgAssignment: member.assignment,
        managedGroups: [],
        managedSubgroups: [],
        isPlaceholder: true,
        canLogin: false,
        mustChangePassword: false
      };
    });

  return { accounts: nextAccounts, placeholderProfiles, memberIdToLocalId };
};

const toTask = (
  row: DbTask,
  index: number,
  profiles: readonly Profile[],
  dbProfileIdToLocalId: ReadonlyMap<string, string>,
  memberIdToLocalId: ReadonlyMap<string, string>
): Task => {
  const resourceName = normalizeText(row.resource_name);
  const assignedTo =
    (row.assigned_member_id ? memberIdToLocalId.get(row.assigned_member_id) : null) ??
    (row.assigned_to ? dbProfileIdToLocalId.get(row.assigned_to) : null) ??
    findProfileByResourceName(profiles, resourceName)?.id ??
    null;
  const reporterId =
    (row.reporter_member_id ? memberIdToLocalId.get(row.reporter_member_id) : null) ??
    (row.reporter_id ? dbProfileIdToLocalId.get(row.reporter_id) : null) ??
    assignedTo;

  return {
    campaignId: row.campaign_id,
    assignedMemberId: row.assigned_member_id,
    reporterMemberId: row.reporter_member_id,
    id: row.id,
    stt: Number.isFinite(row.stt) ? Number(row.stt) : index + 1,
    taskName: normalizeText(row.task_name),
    wo: normalizeText(row.wo),
    tagname: normalizeText(row.tagname),
    nhom: normalizeText(row.nhom),
    donVi: normalizeText(row.don_vi),
    section: normalizeText(row.section),
    duration: normalizeText(row.duration),
    priority: toPriority(row.priority),
    startDate: normalizeText(row.start_date),
    finishDate: normalizeText(row.finish_date),
    resourceName,
    nhomTruong: normalizeText(row.nhom_truong),
    assignedTo,
    reporterId,
    taskSource: row.task_source === "ad_hoc" ? "ad_hoc" : "plan",
    progressMode: row.progress_mode === "binary" ? "binary" : "continuous",
    createdBy: row.created_by
      ? dbProfileIdToLocalId.get(row.created_by) ?? row.created_by
      : null,
    updatedBy: row.updated_by
      ? dbProfileIdToLocalId.get(row.updated_by) ?? row.updated_by
      : null,
    isCancelled: Boolean(row.is_cancelled),
    cancelReason: normalizeText(row.cancel_reason)
  };
};

const toProgressRecord = (
  row: DbProgress,
  dbProfileIdToLocalId: ReadonlyMap<string, string>,
  memberIdToLocalId: ReadonlyMap<string, string>
): ProgressRecord | null => {
  const taskId = normalizeText(row.task_id);
  const userId = normalizeText(row.user_id);
  const reportDate = normalizeText(row.report_date);

  if (!taskId || !userId || !reportDate || !isProgressPercent(row.percent)) {
    return null;
  }

  return {
    campaignId: row.campaign_id,
    reporterMemberId: row.reporter_member_id,
    taskId,
    userId:
      (row.reporter_member_id ? memberIdToLocalId.get(row.reporter_member_id) : null) ??
      dbProfileIdToLocalId.get(userId) ??
      userId,
    reportDate,
    percent: row.percent,
    note: normalizeText(row.note),
    photoPath:
      (row.photo_paths ?? []).map(normalizeText).find(Boolean) ||
      normalizeText(row.photo_path) ||
      undefined,
    photoPaths: Array.from(
      new Set(
        [...(row.photo_paths ?? []), row.photo_path ?? ""]
          .map(normalizeText)
          .filter(Boolean)
      )
    ).slice(0, 5),
    submittedAt: normalizeText(row.submitted_at) || undefined,
    submittedBy: row.submitted_by
      ? dbProfileIdToLocalId.get(row.submitted_by) ?? row.submitted_by
      : undefined
  };
};

export const GET = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) {
    return toErrorResponse(forbiddenOriginMessage, 403);
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Chua cau hinh Supabase server env nen khong the xac minh phien va tai du lieu."
      },
      { status: 503 }
    );
  }

  const auth = await getAuthenticatedAccount(request, supabase);
  if (!auth.ok) return toErrorResponse(auth.error, auth.status);

  // scope=session: chỉ trả phiên, tài khoản, đợt BDTT; bỏ tasks/progress (trang chủ, đăng nhập).
  const sessionOnly = new URL(request.url).searchParams.get("scope") === "session";

  let campaignData: CampaignData;
  let trialRun;
  try {
    campaignData = await loadCampaignData({
      supabase,
      account: auth.account,
      profileId: auth.profile.id,
      requestedCampaignId: getRequestedCampaignId(request)
    });
    trialRun = sessionOnly
      ? null
      : await getActiveBdttTrialRun(supabase, campaignData.selectedCampaign.id);
  } catch (error) {
    return toErrorResponse(
      error instanceof Error ? error.message : "Không đọc được dữ liệu đợt BDTT.",
      error && typeof error === "object" && "status" in error
        ? Number(error.status) || 500
        : 500
    );
  }

  const [
    profilesResult,
    tasksResult,
    progressResult,
    { data: latestBatch, error: batchError }
  ] =
    await Promise.all([
      listProfiles(supabase),
      sessionOnly
        ? { data: [] as DbTask[], error: null }
        : listTasks(supabase, campaignData.selectedCampaign.id, trialRun?.id ?? null),
      sessionOnly
        ? { data: [] as DbProgress[], error: null }
        : listProgress(supabase, campaignData.selectedCampaign.id, trialRun?.id ?? null),
      sessionOnly
        ? { data: null, error: null }
        : supabase
            .from("import_batches")
            .select("id, file_name, imported_at, row_count")
            .eq("campaign_id", campaignData.selectedCampaign.id)
            .eq("status", "applied")
            .order("imported_at", { ascending: false })
            .limit(1)
            .maybeSingle()
    ]);

  if (profilesResult.error) {
    return NextResponse.json({ ok: false, error: profilesResult.error }, { status: 500 });
  }
  if (tasksResult.error) {
    return NextResponse.json({ ok: false, error: tasksResult.error }, { status: 500 });
  }
  if (progressResult.error) {
    return NextResponse.json({ ok: false, error: progressResult.error }, { status: 500 });
  }
  if (batchError) {
    return NextResponse.json({ ok: false, error: batchError.message }, { status: 500 });
  }

  const typedDbProfiles = profilesResult.data;
  const seededAccounts = applyAccountPasswordRequirements(
    createSeedAccounts(),
    typedDbProfiles
      .filter((profile) => Boolean(profile.username))
      .map((profile) => ({
        username: profile.username ?? "",
        mustChangePassword:
          Boolean(profile.must_change_password) || !normalizeText(profile.password_hash)
      }))
  );
  const baseAccounts = applyAccountProfileOverrides(
    [
      ...seededAccounts,
      ...createProfileBackedAccounts(typedDbProfiles, seededAccounts)
    ],
    typedDbProfiles
  );
  const campaignOrganization = applyCampaignOrganization(
    baseAccounts,
    typedDbProfiles,
    campaignData
  );
  const accounts = campaignOrganization.accounts;
  const profiles = [
    ...createProfilesFromAccounts(accounts),
    ...campaignOrganization.placeholderProfiles
  ];
  const dbProfileIdToLocalId = createDbProfileMap(
    typedDbProfiles,
    profiles
  );
  const tasks = tasksResult.data.map((row, index) =>
    toTask(
      row,
      index,
      profiles,
      dbProfileIdToLocalId,
      campaignOrganization.memberIdToLocalId
    )
  );
  const progress = progressResult.data
    .map((row) =>
      toProgressRecord(
        row,
        dbProfileIdToLocalId,
        campaignOrganization.memberIdToLocalId
      )
    )
    .filter((record): record is ProgressRecord => Boolean(record));

  const data: AppData = {
    campaigns: campaignData.campaigns,
    activeCampaign: campaignData.activeCampaign,
    selectedCampaign: campaignData.selectedCampaign,
    campaignGroups: campaignData.groups,
    campaignSubgroups: campaignData.subgroups,
    campaignMembers: campaignData.members,
    campaignPlanPoints: campaignData.planPoints,
    campaignScheduleEvents: campaignData.scheduleEvents,
    accounts,
    profiles,
    tasks,
    progress,
    dailySnapshots: [],
    offlineQueue: [],
    activeUserId: null,
    planVersion: latestBatch
      ? {
          batchId: (latestBatch as DbImportBatch).id,
          fileName: (latestBatch as DbImportBatch).file_name,
          importedAt: (latestBatch as DbImportBatch).imported_at,
          rowCount: (latestBatch as DbImportBatch).row_count ?? tasks.length
        }
      : undefined,
    trialRun: trialRun
      ? { id: trialRun.id, name: trialRun.name, startedAt: trialRun.startedAt }
      : undefined
  };
  const scopedAccount =
    accounts.find((account) => account.username === auth.account.username) ?? auth.account;
  const scopedData = getCampaignScopedAppData({
    data: { ...data, activeUserId: scopedAccount.id },
    account: scopedAccount,
    profileId: auth.profile.id
  });
  const visibleProfileIds = new Set(scopedData.profiles.map((profile) => profile.id));
  const responseData: AppData = {
    ...scopedData,
    accounts: sanitizeAccounts(accounts, visibleProfileIds),
    activeUserId: scopedAccount.id
  };

  const body = JSON.stringify({
    ok: true,
    data: responseData,
    meta: {
      source: "supabase",
      scope: sessionOnly ? "session" : "full",
      taskCount: responseData.tasks.length,
      progressCount: responseData.progress.length
    }
  });
  // ETag theo nội dung: lần làm mới định kỳ không có gì mới thì trả 304, không gửi lại cả khối.
  const etag = `"${createHash("sha1").update(body).digest("base64url")}"`;
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "private, no-cache",
    etag
  };
  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, { status: 304, headers });
  }
  return new NextResponse(body, { status: 200, headers });
};
