import type { SupabaseClient } from "@supabase/supabase-js";
import {
  applyAccountProfileOverrides,
  createSeedAccounts,
  getLoginUsername
} from "@/lib/accounts";
import {
  AUTH_SESSION_COOKIE,
  getRequestCookie,
  verifyAuthSessionToken
} from "@/lib/authSession";
import {
  canManagePersonnelOrg,
  canReportBdttTask,
  isDataAdminAccount
} from "@/lib/permissions";
import type { AuthAccount, OrgRole, Task, UserRole } from "@/types/domain";

interface DbProfile {
  readonly id: string;
  readonly username: string | null;
  readonly email?: string | null;
  readonly employee_code?: string | null;
  readonly full_name?: string | null;
  readonly resource_name?: string | null;
  readonly role: UserRole | null;
  readonly is_active: boolean | null;
  readonly org_group?: string | null;
  readonly subgroup?: string | null;
  readonly org_role?: string | null;
}

interface DbTaskOwnership {
  readonly id: string;
  readonly assigned_to: string | null;
  readonly reporter_id?: string | null;
  readonly is_cancelled: boolean | null;
  readonly progress_mode?: "continuous" | "binary" | null;
}

export interface AuthenticatedProfile {
  readonly id: string;
  readonly username: string;
  readonly email?: string | null;
  readonly employee_code?: string | null;
  readonly full_name?: string | null;
  readonly resource_name?: string | null;
  readonly role: UserRole;
  readonly org_group?: string | null;
  readonly subgroup?: string | null;
  readonly org_role?: string | null;
}

export type ApiAuthResult =
  | { readonly ok: true; readonly profile: AuthenticatedProfile }
  | { readonly ok: false; readonly status: number; readonly error: string };

export type ApiAccountAuthResult =
  | {
      readonly ok: true;
      readonly profile: AuthenticatedProfile;
      readonly account: AuthAccount;
    }
  | { readonly ok: false; readonly status: number; readonly error: string };

export type TaskOwnershipResult =
  | { readonly ok: true; readonly task: DbTaskOwnership }
  | { readonly ok: false; readonly status: number; readonly error: string };

export const getLocalAccountIdForUsername = (username: string): string =>
  `user-${getLoginUsername(username)}`;

export const isSessionProfileReference = (
  value: string,
  profile: Pick<AuthenticatedProfile, "id" | "username">
): boolean => {
  const normalizedValue = value.trim().toLowerCase();
  return (
    normalizedValue === profile.id.toLowerCase() ||
    normalizedValue === getLocalAccountIdForUsername(profile.username).toLowerCase()
  );
};

export const getAuthenticatedProfile = async (
  request: Request,
  supabase: SupabaseClient
): Promise<ApiAuthResult> => {
  const session = await verifyAuthSessionToken(
    getRequestCookie(request, AUTH_SESSION_COOKIE)
  );
  if (!session) {
    return {
      ok: false,
      status: 401,
      error: "Phien dang nhap khong hop le. Vui long dang nhap lai."
    };
  }

  const profileResult = await supabase
    .from("profiles")
    .select("id, username, email, employee_code, full_name, resource_name, role, is_active, org_group, subgroup, org_role")
    .eq("id", session.profileId)
    .maybeSingle();
  let profile = profileResult.data as DbProfile | null;
  let profileError = profileResult.error;

  if (
    profileError &&
    ["org_group", "subgroup", "org_role"].some((column) =>
      profileError?.message.toLowerCase().includes(column)
    )
  ) {
    const fallback = await supabase
      .from("profiles")
      .select("id, username, email, employee_code, full_name, resource_name, role, is_active")
      .eq("id", session.profileId)
      .maybeSingle();
    profile = fallback.data as DbProfile | null;
    profileError = fallback.error;
  }

  if (profileError) {
    return { ok: false, status: 500, error: profileError.message };
  }

  if (!profile?.id || !profile.username) {
    return { ok: false, status: 401, error: "Khong tim thay profile dang nhap." };
  }
  if (profile.is_active === false) {
    return { ok: false, status: 403, error: "Tai khoan chua duoc kich hoat." };
  }
  if (getLoginUsername(profile.username) !== getLoginUsername(session.username)) {
    return { ok: false, status: 401, error: "Phien dang nhap khong khop tai khoan." };
  }

  return {
    ok: true,
    profile: {
      id: profile.id,
      username: getLoginUsername(profile.username),
      email: profile.email,
      employee_code: profile.employee_code,
      full_name: profile.full_name,
      resource_name: profile.resource_name,
      role: profile.role ?? "worker",
      org_group: profile.org_group,
      subgroup: profile.subgroup,
      org_role: profile.org_role
    }
  };
};

export const getAuthenticatedAccount = async (
  request: Request,
  supabase: SupabaseClient
): Promise<ApiAccountAuthResult> => {
  const auth = await getAuthenticatedProfile(request, supabase);
  if (!auth.ok) return auth;

  const seededAccount =
    createSeedAccounts().find(
      (item) => getLoginUsername(item.username) === auth.profile.username
    ) ?? null;
  if (!seededAccount) {
    const orgRoleValues = new Set<OrgRole>([
      "toTruong", "nhomTruong", "nhomPho", "pnt", "member", "supervisor", "placeholder"
    ]);
    const orgRole = orgRoleValues.has(auth.profile.org_role as OrgRole)
      ? auth.profile.org_role as OrgRole
      : "member";
    const username = auth.profile.username;
    return {
      ok: true,
      profile: auth.profile,
      account: {
        id: auth.profile.id,
        username,
        email: auth.profile.email?.trim() || `${username}@bdtt.local`,
        employeeCode: auth.profile.employee_code?.trim() || username.toUpperCase(),
        fullName: auth.profile.full_name?.trim() || username,
        resourceName: auth.profile.resource_name?.trim() || auth.profile.full_name?.trim() || username,
        role: auth.profile.role,
        orgGroup: auth.profile.org_group?.trim() || "",
        subgroup: auth.profile.subgroup?.trim() || "",
        orgRole,
        orgTitle: orgRole,
        orgAssignment: "",
        managedGroups: [],
        managedSubgroups: [],
        isPlaceholder: false,
        canLogin: true,
        password: "",
        mustChangePassword: false
      }
    };
  }
  const account = applyAccountProfileOverrides(
    [seededAccount],
    [auth.profile]
  )[0];
  if (!account) {
    return {
      ok: false,
      status: 403,
      error: "Tai khoan chua co trong danh sach noi bo."
    };
  }
  if (!account.canLogin) {
    return {
      ok: false,
      status: 403,
      error: "Tai khoan tam chua duoc kich hoat."
    };
  }

  return {
    ok: true,
    profile: auth.profile,
    account
  };
};

export const getAuthenticatedDataAdmin = async (
  request: Request,
  supabase: SupabaseClient
): Promise<ApiAccountAuthResult> => {
  const auth = await getAuthenticatedAccount(request, supabase);
  if (!auth.ok) return auth;

  if (!isDataAdminAccount(auth.account)) {
    return {
      ok: false,
      status: 403,
      error: "Chi tai khoan DATA admin moi duoc thuc hien thao tac nay."
    };
  }

  return auth;
};

export const getAuthenticatedAdmin = async (
  request: Request,
  supabase: SupabaseClient
): Promise<ApiAccountAuthResult> => {
  const auth = await getAuthenticatedAccount(request, supabase);
  if (!auth.ok) return auth;

  if (auth.account.role !== "admin") {
    return {
      ok: false,
      status: 403,
      error: "Chi tai khoan admin moi duoc thuc hien thao tac nay."
    };
  }

  return auth;
};

export const getAuthenticatedPersonnelAdmin = async (
  request: Request,
  supabase: SupabaseClient
): Promise<ApiAccountAuthResult> => {
  const auth = await getAuthenticatedAccount(request, supabase);
  if (!auth.ok) return auth;

  if (!canManagePersonnelOrg(auth.account)) {
    return {
      ok: false,
      status: 403,
      error: "Chỉ vinhlpp và kiaq được quản lý sơ đồ nhân sự."
    };
  }

  return auth;
};

export const isUuid = (value: string): boolean => {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
};

const normalizeText = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const canUseSharedReportingScope = async (
  supabase: SupabaseClient,
  profileId: string,
  task: DbTaskOwnership
): Promise<{ readonly allowed: boolean; readonly error: string | null }> => {
  const profileIds = Array.from(
    new Set(
      [profileId, task.assigned_to, task.reporter_id].filter(
        (value): value is string => Boolean(value)
      )
    )
  );
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, org_group, subgroup")
    .in("id", profileIds);
  if (error) return { allowed: false, error: error.message };

  const seedAccountsByUsername = new Map(
    createSeedAccounts().map((account) => [getLoginUsername(account.username), account])
  );
  const profiles = (data ?? []).map((profile) => {
    const username = getLoginUsername(normalizeText(profile.username));
    const seedAccount = seedAccountsByUsername.get(username);
    return {
      id: String(profile.id),
      username,
      orgGroup: normalizeText(profile.org_group) || seedAccount?.orgGroup || "",
      subgroup: normalizeText(profile.subgroup) || seedAccount?.subgroup || ""
    };
  });
  const currentProfile = profiles.find((profile) => profile.id === profileId);
  return {
    allowed: currentProfile
      ? canReportBdttTask(
          currentProfile,
          {
            assignedTo: task.assigned_to,
            reporterId: task.reporter_id ?? null
          },
          profiles
        )
      : false,
    error: null
  };
};

export const getTaskReportOwnerId = (
  task: Pick<DbTaskOwnership, "assigned_to" | "reporter_id">,
  submitterId: string
): string => task.reporter_id ?? task.assigned_to ?? submitterId;

const findTaskForProfile = async (
  supabase: SupabaseClient,
  profileId: string,
  task: Pick<Task, "id" | "tagname" | "wo">,
  allowReporter: boolean
): Promise<TaskOwnershipResult> => {
  let query = supabase
    .from("tasks")
    .select("id, assigned_to, reporter_id, is_cancelled, progress_mode")
    .limit(1);

  if (isUuid(task.id)) {
    query = query.eq("id", task.id);
  } else {
    const tagname = normalizeText(task.tagname);
    if (!tagname) {
      return {
        ok: false,
        status: 400,
        error: "Thieu tagname de xac dinh hang muc."
      };
    }
    query = query.eq("tagname", tagname).eq("assigned_to", profileId);
    const wo = normalizeText(task.wo);
    if (wo) query = query.eq("wo", wo);
  }

  const { data, error } = await query.maybeSingle();
  if (error) return { ok: false, status: 500, error: error.message };

  const dbTask = data as DbTaskOwnership | null;
  let canAccess =
    dbTask?.assigned_to === profileId ||
    (allowReporter && dbTask?.reporter_id === profileId);
  if (dbTask?.id && allowReporter && !canAccess) {
    const sharedScope = await canUseSharedReportingScope(
      supabase,
      profileId,
      dbTask
    );
    if (sharedScope.error) {
      return { ok: false, status: 500, error: sharedScope.error };
    }
    canAccess = sharedScope.allowed;
  }
  if (!dbTask?.id || !canAccess) {
    return {
      ok: false,
      status: 403,
      error: "Khong co quyen thao tac hang muc nay."
    };
  }

  return { ok: true, task: dbTask };
};

export const findOwnedTask = async (
  supabase: SupabaseClient,
  profileId: string,
  task: Pick<Task, "id" | "tagname" | "wo">
): Promise<TaskOwnershipResult> =>
  findTaskForProfile(supabase, profileId, task, false);

export const findReportableTask = async (
  supabase: SupabaseClient,
  profileId: string,
  task: Pick<Task, "id" | "tagname" | "wo">
): Promise<TaskOwnershipResult> =>
  findTaskForProfile(supabase, profileId, task, true);
