import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getLoginUsername } from "@/lib/accounts";
import type { ActiveBdttTrialRun } from "@/lib/api/demoMode";
import { getReportClock } from "@/lib/date";
import { DATA_ADMIN_USERNAME } from "@/lib/permissions";
import type { AuthenticatedProfile } from "@/lib/api/session";

const REPORTER_REMINDER_MINUTES = 13 * 60 + 30;
const REPORT_CUTOFF_MINUTES = 14 * 60;
const PAGE_SIZE = 1000;

export type BdttReminderPhase = "none" | "reporter" | "summary";

interface CampaignMemberRow {
  readonly profile_id: string | null;
  readonly full_name: string | null;
  readonly group_id: string | null;
  readonly role_code: string;
  readonly is_active: boolean | null;
  readonly can_report: boolean | null;
}

interface ReporterSummary {
  readonly id: string;
  readonly fullName: string;
  readonly orgGroup: string;
}

export const resolveBdttReporterOrgGroup = ({
  orgGroup
}: {
  readonly username?: string | null;
  readonly orgGroup: string | null;
}): string =>
  orgGroup?.trim() ||
  "Chưa phân nhóm";

export const formatMissingReporterGroupSummary = (
  reporters: readonly Pick<ReporterSummary, "orgGroup">[]
): readonly string[] => {
  const counts = new Map<string, number>();
  reporters.forEach((reporter) => {
    counts.set(reporter.orgGroup, (counts.get(reporter.orgGroup) ?? 0) + 1);
  });
  return [...counts.entries()]
    .sort(([left], [right]) => left.localeCompare(right, "vi"))
    .map(([orgGroup, count]) => `• ${orgGroup}: ${count} người`);
};

interface TaskStartRow {
  readonly start_date: string | null;
}

export const BDTT_REMINDER_EVENT_TYPE_LIST = [
  "bdtt_reporter_reminder",
  "bdtt_admin_missing_report_summary",
  "bdtt_group_missing_report_summary"
] as const;

export const BDTT_REMINDER_EVENT_TYPES: ReadonlySet<string> = new Set(
  BDTT_REMINDER_EVENT_TYPE_LIST
);

export const getBdttReminderPhase = (now: Date = new Date()): BdttReminderPhase => {
  const clock = getReportClock(now);
  const minutes = clock.hour * 60 + clock.minute;
  if (minutes >= REPORT_CUTOFF_MINUTES) return "summary";
  if (minutes >= REPORTER_REMINDER_MINUTES) return "reporter";
  return "none";
};

export const createBdttReminderNotificationId = (key: string): string => {
  const hash = createHash("sha256").update(key).digest("hex");
  const variant = ((Number.parseInt(hash[16] ?? "0", 16) & 0x3) | 0x8).toString(16);
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-${variant}${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
};

export const getMissingBdttReporters = ({
  profiles,
  reportingRoleIds,
  submittedReporterIds,
  orgGroup
}: {
  readonly profiles: readonly ReporterSummary[];
  readonly reportingRoleIds: ReadonlySet<string>;
  readonly submittedReporterIds: ReadonlySet<string>;
  readonly orgGroup?: string;
}): ReporterSummary[] =>
  profiles
    .filter(
      (profile) =>
        reportingRoleIds.has(profile.id) &&
        !submittedReporterIds.has(profile.id) &&
        (!orgGroup || profile.orgGroup === orgGroup)
    )
    .sort((left, right) => left.fullName.localeCompare(right.fullName, "vi"));

export const getBdttReportActionWindow = (
  calendarDate: string
): { readonly start: string; readonly end: string } => {
  const start = new Date(`${calendarDate}T00:00:00+07:00`);
  const end = new Date(start.getTime() + 86_400_000);
  return { start: start.toISOString(), end: end.toISOString() };
};

export const isBdttReminderDateEligible = (
  reportDate: string,
  firstTaskStartDate: string | null
): boolean => Boolean(firstTaskStartDate && reportDate >= firstTaskStartDate);

export const isBdttReminderNotificationVisible = ({
  eventType,
  createdAt,
  firstTaskStartDate
}: {
  readonly eventType: string;
  readonly createdAt: string;
  readonly firstTaskStartDate: string | null;
}): boolean => {
  if (!BDTT_REMINDER_EVENT_TYPES.has(eventType)) return true;
  if (!firstTaskStartDate) return false;
  const firstStart = Date.parse(getBdttReportActionWindow(firstTaskStartDate).start);
  const created = Date.parse(createdAt);
  return Number.isFinite(created) && created >= firstStart;
};

export const getFirstBdttTaskStartDate = async (
  supabase: SupabaseClient,
  trialRunId: string | null,
  campaignId: string
): Promise<string | null> => {
  let query = supabase
    .from("tasks")
    .select("start_date")
    .eq("campaign_id", campaignId)
    .eq("is_cancelled", false)
    .not("start_date", "is", null)
    .order("start_date", { ascending: true })
    .limit(1);
  query = trialRunId
    ? query.or(`trial_run_id.is.null,trial_run_id.eq.${trialRunId}`)
    : query.is("trial_run_id", null);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const startDate = ((data ?? []) as TaskStartRow[])[0]?.start_date?.trim() ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : null;
};

const hasNotification = async (
  supabase: SupabaseClient,
  notificationId: string
): Promise<boolean> => {
  const { count, error } = await supabase
    .from("app_notifications")
    .select("id", { count: "exact", head: true })
    .eq("id", notificationId);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
};

const hasReportedDuringDay = async (
  supabase: SupabaseClient,
  profileId: string,
  calendarDate: string,
  trialRunId: string | null,
  campaignId: string
): Promise<boolean> => {
  const actionWindow = getBdttReportActionWindow(calendarDate);
  let query = supabase
    .from("progress")
    .select("task_id", { count: "exact", head: true })
    .eq("campaign_id", campaignId)
    .eq("user_id", profileId)
    .gte("submitted_at", actionWindow.start)
    .lt("submitted_at", actionWindow.end);
  query = trialRunId
    ? query.eq("trial_run_id", trialRunId)
    : query.is("trial_run_id", null);
  const { count, error } = await query;
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
};

const hasReportingRole = async (
  supabase: SupabaseClient,
  profileId: string,
  trialRunId: string | null,
  campaignId: string
): Promise<boolean> => {
  let query = supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("campaign_id", campaignId)
    .eq("reporter_id", profileId)
    .eq("is_cancelled", false);
  query = trialRunId
    ? query.or(`trial_run_id.is.null,trial_run_id.eq.${trialRunId}`)
    : query.is("trial_run_id", null);
  const { count, error } = await query;
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
};

const listReportingRoleIds = async (
  supabase: SupabaseClient,
  trialRunId: string | null,
  campaignId: string
): Promise<Set<string>> => {
  const reporterIds = new Set<string>();
  let page = 0;
  while (true) {
    let query = supabase
      .from("tasks")
      .select("id, reporter_id")
      .eq("campaign_id", campaignId)
      .eq("is_cancelled", false)
      .not("reporter_id", "is", null)
      .order("id", { ascending: true })
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
    query = trialRunId
      ? query.or(`trial_run_id.is.null,trial_run_id.eq.${trialRunId}`)
      : query.is("trial_run_id", null);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    (data ?? []).forEach((row) => {
      if (row.reporter_id) reporterIds.add(String(row.reporter_id));
    });
    if (!data || data.length < PAGE_SIZE) break;
    page += 1;
  }
  return reporterIds;
};

const listSubmittedReporterIds = async (
  supabase: SupabaseClient,
  reporterIds: readonly string[],
  calendarDate: string,
  trialRunId: string | null,
  campaignId: string
): Promise<Set<string>> => {
  if (reporterIds.length === 0) return new Set();
  const actionWindow = getBdttReportActionWindow(calendarDate);
  const submittedIds = new Set<string>();
  let page = 0;
  while (true) {
    let query = supabase
      .from("progress")
      .select("task_id, user_id")
      .eq("campaign_id", campaignId)
      .in("user_id", reporterIds)
      .gte("submitted_at", actionWindow.start)
      .lt("submitted_at", actionWindow.end)
      .order("task_id", { ascending: true })
      .order("user_id", { ascending: true })
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
    query = trialRunId
      ? query.eq("trial_run_id", trialRunId)
      : query.is("trial_run_id", null);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    (data ?? []).forEach((row) => {
      if (row.user_id) submittedIds.add(String(row.user_id));
    });
    if (!data || data.length < PAGE_SIZE) break;
    page += 1;
  }
  return submittedIds;
};

const listReporterProfiles = async (
  supabase: SupabaseClient,
  campaignId: string
): Promise<ReporterSummary[]> => {
  const [{ data, error }, { data: groups, error: groupsError }] = await Promise.all([
    supabase
      .from("bdtt_campaign_members")
      .select("profile_id, full_name, group_id, role_code, is_active, can_report")
      .eq("campaign_id", campaignId)
      .not("profile_id", "is", null)
      .eq("can_report", true)
      .eq("is_active", true),
    supabase
      .from("bdtt_campaign_groups")
      .select("id, name")
      .eq("campaign_id", campaignId)
  ]);
  if (error) throw new Error(error.message);
  if (groupsError) throw new Error(groupsError.message);
  const groupNameById = new Map(
    (groups ?? []).map((group) => [String(group.id), String(group.name)])
  );
  return ((data ?? []) as CampaignMemberRow[]).map((member) => ({
    id: String(member.profile_id),
    fullName: member.full_name?.trim() || String(member.profile_id),
    orgGroup: resolveBdttReporterOrgGroup({
      orgGroup: member.group_id ? groupNameById.get(member.group_id) ?? null : null
    })
  }));
};

const insertNotification = async (
  supabase: SupabaseClient,
  input: {
    readonly id: string;
    readonly recipientId: string;
    readonly eventType: string;
    readonly href: string;
    readonly title: string;
    readonly message: string;
    readonly trialRunId: string | null;
    readonly campaignId: string;
  }
): Promise<void> => {
  const { error } = await supabase.from("app_notifications").upsert(
    {
      id: input.id,
      recipient_id: input.recipientId,
      module: "bdtt",
      event_type: input.eventType,
      entity_id: null,
      href: input.href,
      title: input.title,
      message: input.message,
      trial_run_id: input.trialRunId,
      campaign_id: input.campaignId
    },
    { onConflict: "id", ignoreDuplicates: true }
  );
  if (error) throw new Error(error.message);
};

const formatReportDate = (date: string): string => {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
};

const createReporterReminder = async (
  supabase: SupabaseClient,
  profile: AuthenticatedProfile,
  reportDate: string,
  trialRunId: string | null,
  campaignId: string
): Promise<void> => {
  const contextKey = trialRunId ?? "live";
  const notificationId = createBdttReminderNotificationId(
    `bdtt:reporter-reminder:${campaignId}:${contextKey}:${reportDate}:${profile.id}`
  );
  if (await hasNotification(supabase, notificationId)) return;
  if (await hasReportedDuringDay(supabase, profile.id, reportDate, trialRunId, campaignId)) return;
  if (!(await hasReportingRole(supabase, profile.id, trialRunId, campaignId))) return;

  await insertNotification(supabase, {
    id: notificationId,
    recipientId: profile.id,
    eventType: "bdtt_reporter_reminder",
    href: "/worker",
    title: "Nhắc báo cáo BDTT trước 14:00",
    message: `Bạn chưa gửi báo cáo ngày ${formatReportDate(reportDate)}. Vui lòng cập nhật trước 14:00.`,
    trialRunId,
    campaignId
  });
};

const createMissingReportSummary = async (
  supabase: SupabaseClient,
  profile: AuthenticatedProfile,
  reportDate: string,
  trialRunId: string | null,
  campaignId: string
): Promise<void> => {
  const username = getLoginUsername(profile.username);
  const isDataAdmin = username === DATA_ADMIN_USERNAME;
  const { data: membership, error: membershipError } = await supabase
    .from("bdtt_campaign_members")
    .select("role_code, group_id")
    .eq("campaign_id", campaignId)
    .eq("profile_id", profile.id)
    .eq("is_active", true)
    .maybeSingle();
  if (membershipError) throw new Error(membershipError.message);
  const groupId = membership?.group_id ? String(membership.group_id) : "";
  const { data: group, error: groupError } = groupId
    ? await supabase
        .from("bdtt_campaign_groups")
        .select("name")
        .eq("campaign_id", campaignId)
        .eq("id", groupId)
        .maybeSingle()
    : { data: null, error: null };
  if (groupError) throw new Error(groupError.message);
  const orgGroup = group?.name ? String(group.name).trim() : "";
  const isGroupLeader = membership?.role_code === "nhomTruong" && Boolean(orgGroup);
  if (!isDataAdmin && !isGroupLeader) return;

  const eventType = isDataAdmin
    ? "bdtt_admin_missing_report_summary"
    : "bdtt_group_missing_report_summary";
  const contextKey = trialRunId ?? "live";
  const notificationId = createBdttReminderNotificationId(
    `bdtt:${eventType}:${campaignId}:${contextKey}:${reportDate}:${profile.id}`
  );
  if (await hasNotification(supabase, notificationId)) return;

  const reportingRoleIds = await listReportingRoleIds(supabase, trialRunId, campaignId);
  if (reportingRoleIds.size === 0) return;
  const profiles = await listReporterProfiles(supabase, campaignId);
  const scopedProfiles = profiles.filter(
    (reporter) => reportingRoleIds.has(reporter.id) && (isDataAdmin || reporter.orgGroup === orgGroup)
  );
  if (scopedProfiles.length === 0) return;
  const scopedReporterIds = scopedProfiles.map((reporter) => reporter.id);
  const submittedReporterIds = await listSubmittedReporterIds(
    supabase,
    scopedReporterIds,
    reportDate,
    trialRunId,
    campaignId
  );
  const missing = getMissingBdttReporters({
    profiles: scopedProfiles,
    reportingRoleIds,
    submittedReporterIds,
    orgGroup: isDataAdmin ? undefined : orgGroup
  });
  const scopeLabel = isDataAdmin ? "Toàn tổ" : orgGroup;
  const countLabel = `${missing.length}/${scopedProfiles.length} người chưa báo cáo`;
  const groupSummary = formatMissingReporterGroupSummary(missing);

  await insertNotification(supabase, {
    id: notificationId,
    recipientId: profile.id,
    eventType,
    href: "/admin/tasks?tab=personnel",
    title: `14:00 · ${scopeLabel}: ${countLabel}`,
    message:
      missing.length > 0
        ? [
            formatReportDate(reportDate),
            ...groupSummary,
            "Mở danh sách Nhân sự để kiểm tra từng người."
          ].join("\n")
        : `${formatReportDate(reportDate)} · Tất cả người có vai trò báo cáo đã gửi báo cáo.`,
    trialRunId,
    campaignId
  });
};

export const createDueBdttReminderNotifications = async (
  supabase: SupabaseClient,
  profile: AuthenticatedProfile,
  trialRun: ActiveBdttTrialRun | null,
  firstTaskStartDate: string | null,
  campaignId: string,
  now: Date = new Date()
): Promise<void> => {
  const phase = getBdttReminderPhase(now);
  if (phase === "none") return;
  const reportDate = getReportClock(now).calendarDate;
  if (!isBdttReminderDateEligible(reportDate, firstTaskStartDate)) return;
  const trialRunId = trialRun?.id ?? null;
  if (phase === "reporter") {
    await createReporterReminder(supabase, profile, reportDate, trialRunId, campaignId);
    return;
  }
  await createMissingReportSummary(supabase, profile, reportDate, trialRunId, campaignId);
};
