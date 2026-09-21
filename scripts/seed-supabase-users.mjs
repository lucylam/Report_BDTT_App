import { createClient } from "@supabase/supabase-js";
import { randomBytes, scryptSync } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

const DEFAULT_PASSWORD = "123456";
const PASSWORD_KEY_LENGTH = 64;
const INTERNAL_AUTH_DOMAIN = "bdtt.local";
const ACCOUNT_SOURCE = "lib/org2026.ts";

const args = new Set(process.argv.slice(2));
const isDryRun = args.has("--dry-run");
const shouldResetPassword = args.has("--reset-password");
const selectedUsernamesArg = process.argv
  .slice(2)
  .find((arg) => arg.startsWith("--usernames="));
const selectedUsernames = new Set(
  (selectedUsernamesArg?.slice("--usernames=".length) ?? "")
    .split(",")
    .map((username) => username.trim().toLowerCase())
    .filter(Boolean)
);
const seedPassword = process.env.BDTT_SEED_PASSWORD?.trim() || DEFAULT_PASSWORD;
const protectedViewerUsernames = new Set(["zoneamo", "zoneure", "zoneuti", "guest"]);

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    [
      "Missing required environment variables.",
      "Set SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL.",
      "Set SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY.",
      "",
      "Example:",
      "$env:SUPABASE_URL='https://xxxx.supabase.co'",
      "$env:SUPABASE_SECRET_KEY='sb_secret_xxx'",
      "npm run seed:supabase-users -- --dry-run"
    ].join("\n")
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

const getUsername = (email) => email.split("@")[0]?.trim().toLowerCase() ?? email;
const getInternalEmail = (username) => `${username}@${INTERNAL_AUTH_DOMAIN}`;
const toResourceName = (fullName) => fullName.toUpperCase();
const hashPassword = (password) => {
  const salt = randomBytes(16).toString("base64url");
  const hash = scryptSync(password, salt, PASSWORD_KEY_LENGTH).toString("base64url");
  return `scrypt:v1:${salt}:${hash}`;
};

const parsePersonRows = (source) => {
  const rows = [];
  const rowPattern =
    /person\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"/g;

  for (const match of source.matchAll(rowPattern)) {
    rows.push({
      fullName: match[1],
      employeeCode: match[2],
      sourceEmail: match[3],
      explicitRole: match[4],
      canLogin: true,
      mustChangePassword: true
    });
  }

  return rows;
};

const parseZoneViewerRows = (source) => {
  const rows = [];
  const rowPattern = /zoneViewer\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\)/g;

  for (const match of source.matchAll(rowPattern)) {
    rows.push({
      fullName: match[1],
      employeeCode: match[2].toUpperCase(),
      sourceEmail: `${match[2]}@bdtt.local`,
      explicitRole: "worker",
      username: match[2],
      canLogin: true,
      mustChangePassword: false
    });
  }

  return rows;
};

const parseGlobalViewerRows = (source) => {
  const rows = [];
  const rowPattern = /globalViewer\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\)/g;

  for (const match of source.matchAll(rowPattern)) {
    rows.push({
      fullName: match[1],
      employeeCode: match[2].toUpperCase(),
      sourceEmail: `${match[2]}@bdtt.local`,
      explicitRole: "worker",
      username: match[2],
      canLogin: true,
      mustChangePassword: false
    });
  }

  return rows;
};

const parsePlaceholderRows = (source) => {
  const rows = [];
  const rowPattern = /placeholder\(\s*"([^"]+)"\s*,\s*"([^"]+)"/g;

  for (const match of source.matchAll(rowPattern)) {
    rows.push({
      fullName: match[2],
      employeeCode: match[1].toUpperCase(),
      sourceEmail: `${match[1]}@placeholder.local`,
      explicitRole: "worker",
      username: match[1],
      canLogin: false,
      mustChangePassword: false
    });
  }

  return rows;
};

const loadAccounts = async () => {
  const source = await readFile(path.join(process.cwd(), ACCOUNT_SOURCE), "utf8");
  const seeds = [
    ...parsePersonRows(source),
    ...parseZoneViewerRows(source),
    ...parseGlobalViewerRows(source),
    ...parsePlaceholderRows(source)
  ];

  if (seeds.length === 0) {
    throw new Error(`Cannot find organization seed rows in ${ACCOUNT_SOURCE}`);
  }

  return seeds.map((seed) => {
    const username = seed.username ?? getUsername(seed.sourceEmail);
    const role = seed.explicitRole;

    return {
      authEmail: getInternalEmail(username),
      username,
      employeeCode: seed.employeeCode,
      fullName: seed.fullName,
      resourceName: toResourceName(seed.fullName),
      nhom: role === "admin" ? "Supervisor" : "Chưa phân nhóm",
      nhomTruong: "",
      role,
      sourceEmail: seed.sourceEmail.toLowerCase(),
      canLogin: seed.canLogin,
      mustChangePassword: seed.mustChangePassword
    };
  });
};

const listAllUsers = async () => {
  const users = [];
  let page = 1;
  const perPage = 1000;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage
    });

    if (error) {
      throw new Error(`Failed to list auth users: ${error.message}`);
    }

    users.push(...data.users);
    if (data.users.length < perPage) break;
    page += 1;
  }

  return users;
};

const assertDatabaseReady = async () => {
  const requiredTables = ["profiles", "tasks", "progress"];

  for (const table of requiredTables) {
    const { error } = await supabase
      .from(table)
      .select("id")
      .limit(1);

    if (error) {
      const hint = error.message.toLowerCase().includes("invalid api key")
        ? " Check that SUPABASE_SECRET_KEY belongs to the same project as SUPABASE_URL."
        : " Apply Supabase migrations before seeding users.";
      throw new Error(
        `Database is not ready. Cannot access public.${table}: ${error.message}.${hint}`
      );
    }
  }
};

const createOrUpdateAuthUser = async (account, existingUser) => {
  if (isDryRun) {
    return {
      id: existingUser?.id ?? "dry-run-user-id",
      action: existingUser ? "exists" : "create"
    };
  }

  if (existingUser) {
    if (!shouldResetPassword) {
      return { id: existingUser.id, action: "exists" };
    }

    const { data, error } = await supabase.auth.admin.updateUserById(existingUser.id, {
      password: seedPassword,
      email_confirm: true,
      user_metadata: {
        username: account.username,
        full_name: account.fullName
      }
    });

    if (error) {
      throw new Error(`Failed to reset password for ${account.username}: ${error.message}`);
    }

    return { id: data.user.id, action: "reset-password" };
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email: account.authEmail,
    password: seedPassword,
    email_confirm: true,
    user_metadata: {
      username: account.username,
      full_name: account.fullName
    }
  });

  if (error) {
    throw new Error(`Failed to create ${account.username}: ${error.message}`);
  }

  return { id: data.user.id, action: "create" };
};

const upsertProfile = async (account, authUserId, action) => {
  const profile = {
    id: authUserId,
    email: account.authEmail,
    username: account.username,
    employee_code: account.employeeCode,
    full_name: account.fullName,
    resource_name: account.resourceName,
    nhom: account.nhom,
    nhom_truong: account.nhomTruong,
    role: account.role,
    is_active: true
  };

  if (action === "create" || action === "reset-password") {
    profile.password_hash = hashPassword(seedPassword);
    profile.must_change_password = account.mustChangePassword;
  }

  if (isDryRun) return;

  const { error } = await supabase.from("profiles").upsert(profile, {
    onConflict: "id"
  });

  if (error) {
    throw new Error(`Failed to upsert profile ${account.username}: ${error.message}`);
  }
};

const main = async () => {
  const allAccounts = await loadAccounts();
  const accounts = selectedUsernames.size > 0
    ? allAccounts.filter((account) => selectedUsernames.has(account.username))
    : allAccounts;
  if (selectedUsernames.size > 0 && accounts.length !== selectedUsernames.size) {
    const found = new Set(accounts.map((account) => account.username));
    const missing = [...selectedUsernames].filter((username) => !found.has(username));
    throw new Error(`Unknown usernames: ${missing.join(", ")}`);
  }
  if (
    !isDryRun &&
    accounts.some((account) => protectedViewerUsernames.has(account.username)) &&
    !process.env.BDTT_SEED_PASSWORD?.trim()
  ) {
    throw new Error("Set BDTT_SEED_PASSWORD before creating read-only viewer accounts.");
  }
  const duplicateUsernames = accounts
    .map((account) => account.username)
    .filter((username, index, usernames) => usernames.indexOf(username) !== index);

  if (duplicateUsernames.length > 0) {
    throw new Error(`Duplicate usernames: ${[...new Set(duplicateUsernames)].join(", ")}`);
  }

  await assertDatabaseReady();

  const existingUsers = await listAllUsers();
  const usersByEmail = new Map(
    existingUsers.map((user) => [user.email?.toLowerCase(), user])
  );

  const summary = {
    create: 0,
    exists: 0,
    "reset-password": 0,
    "skipped-placeholder": 0
  };

  for (const account of accounts) {
    if (!account.canLogin) {
      summary["skipped-placeholder"] += 1;
      console.log(
        `${isDryRun ? "[dry-run] " : ""}${"skipped-placeholder".padEnd(20)} ${account.username.padEnd(
          28
        )} ${account.role.padEnd(6)} ${account.authEmail}`
      );
      continue;
    }

    const existingUser = usersByEmail.get(account.authEmail);
    const result = await createOrUpdateAuthUser(account, existingUser);
    await upsertProfile(account, result.id, result.action);
    summary[result.action] += 1;

    console.log(
      `${isDryRun ? "[dry-run] " : ""}${result.action.padEnd(14)} ${account.username.padEnd(
        10
      )} ${account.role.padEnd(6)} ${account.authEmail}`
    );
  }

  console.log("");
  console.log(
    `Done. total=${accounts.length}, create=${summary.create}, exists=${summary.exists}, reset-password=${summary["reset-password"]}, skipped-placeholder=${summary["skipped-placeholder"]}`
  );
  if (isDryRun) {
    console.log("Dry run only. No Auth users or profiles were changed.");
  }
};

main().catch((error) => {
  console.error("[seed-supabase-users]", error);
  process.exit(1);
});
