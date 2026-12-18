import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import XLSX from "xlsx";
import { weekMonday } from "../lib/xuong/weekly/week.ts";

const WORKSHOP = "xdk";
const YEAR = "2026";
const LAST = `${YEAR}-W50`;
const file = process.argv.slice(2).find(arg => !arg.startsWith("--"));
assert(file, "Pass the path to the workshop week 50 workbook.");
const bytes = fs.readFileSync(file);
const source = path.basename(file);
const checksum = createHash("sha256").update(bytes).digest("hex");
const workbook = XLSX.read(bytes);
const val = (sheet, address) => workbook.Sheets[sheet]?.[address]?.v;
const integer = (sheet, address) => {
  const n = val(sheet, address);
  assert(Number.isSafeInteger(n) && n >= 0, `Invalid count at ${sheet}!${address}`);
  return n;
};
const text = value => String(value ?? "").trim();
const isoDate = value => {
  if (typeof value !== "number") return text(value);
  const d = XLSX.SSF.parse_date_code(value);
  return d ? `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}` : "";
};
const weekId = n => `${YEAR}-W${String(n).padStart(2, "0")}`;
const monthId = n => `${YEAR}-${String(n).padStart(2, "0")}`;
const row = (sheet, n, fields, pct = null) => ({ id: `${sheet}-${n}`, row: n, v: fields, pct });
const status = value => text(value).toLocaleLowerCase("vi-VN");
const reportId = week => {
  const hash = createHash("sha256").update(`workshop-excel-history:${week}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
};

assert.equal(val("Data", "C28"), 50);
const annualPm = Array.from({ length: 12 }, (_, i) => ({ month: monthId(i + 1), planned: integer("Data", `C${7 + i}`), done: integer("Data", `D${7 + i}`) }));
const annualScdx = Array.from({ length: 12 }, (_, i) => ({ month: monthId(i + 1), total: integer("Data", `C${36 + i}`), passed: integer("Data", `D${36 + i}`) }));
assert.equal(annualPm.reduce((n, m) => n + m.planned, 0), integer("Data", "C19"));
assert.equal(annualPm.reduce((n, m) => n + m.done, 0), integer("Data", "D19"));
assert.equal(annualScdx.reduce((n, m) => n + m.total, 0), integer("Data", "C48"));
assert(annualScdx.every(m => m.passed <= m.total));

const journal = new Map();
const detail = "DATA_BC_TUAN";
const fields = { B:"tag", C:"workRequest", D:"workPermit", E:"area", F:"specialty", G:"incident", H:"kind", I:"work", J:"cause", K:"rootCause", L:"causeGroup", N:"date", O:"hours", P:"result", Q:"crew", R:"shift" };
const journalEnd = XLSX.utils.decode_range(workbook.Sheets[detail]["!ref"]).e.r + 1;
for (let r = 2; r <= journalEnd; r++) {
  if (!text(val(detail, `B${r}`))) continue;
  const week = Number(val(detail, `M${r}`));
  assert(Number.isInteger(week) && week >= 1 && week <= 50, `Invalid source week at ${detail}!M${r}`);
  const item = Object.fromEntries(Object.entries(fields).map(([column, field]) => {
    const value = val(detail, `${column}${r}`);
    return [field, field === "date" ? isoDate(value) : field === "hours" ? value ?? null : text(value)];
  }));
  if (!journal.has(week)) journal.set(week, []);
  journal.get(week).push({ row: r, ...item });
}

function makeReport(n, journalRows) {
  const week = weekId(n);
  const sheet = String(n);
  const hasTab = n >= 46;
  const pm = hasTab ? { planned: integer(sheet, "G12"), done: integer(sheet, "F12"), weeklyDone: integer(sheet, "E12"), note: text(val(sheet, "I12")) } : null;
  const scdx = journalRows.filter(r => status(r.kind) === "scđx");
  const sc = n === 50 ? { total: integer("Data", "D28"), passed: integer("Data", "E28"), failed: integer("Data", "F28"), monitoring: integer("Data", "G28"), monitoringIncluded: true }
    : n === 49 ? { total: integer("Data", "D30"), passed: integer("Data", "E30"), failed: null, monitoring: null, monitoringIncluded: false }
    : { total: scdx.length, passed: scdx.filter(r => status(r.result) === "đạt").length,
      failed: scdx.filter(r => status(r.result) === "chưa đạt").length, monitoring: scdx.filter(r => status(r.result) === "theo dõi").length, monitoringIncluded: false };
  const notOk = n === 50 ? [2, 3, 4].map(r => row("BC_LĐNM", r, { item_tag: text(val("BC_LĐNM", `J${r}`)), content: text(val("BC_LĐNM", `K${r}`)), status_note: text(val("BC_LĐNM", `L${r}`)), result: "Chưa đạt" }))
    : n === 49 ? [] : scdx.filter(r => status(r.result) === "chưa đạt").map(r => row(detail, r.row, { item_tag:r.tag, wo:r.workRequest, content:r.incident, status_note:r.work, cause:r.cause, result:r.result }));
  const resolved = n === 50 ? [2, 3, 4, 5, 6, 7, 8].map(r => row(detail, r, { item: text(val(detail, `T${r}`)), content: text(val(detail, `U${r}`)), status_note: text(val(detail, `V${r}`)), result: "Đã xử lý" }, 100)) : [];
  const projects = hasTab ? Array.from({ length: 10 }, (_, i) => 20 + i).flatMap(r => {
    const title = text(val(sheet, `C${r}`));
    if (!title) return [];
    const rawPct = val(sheet, `H${r}`);
    const extra = !text(val(sheet, `C${r + 1}`)) && r < 29 ? text(val(sheet, `I${r + 1}`)) : "";
    return [row(sheet, r, { title, content: text(val(sheet, `D${r}`)), status_note: [text(val(sheet, `I${r}`)), extra].filter(Boolean).join("\n"), owner: text(val(sheet, `J${r}`)), milestone: isoDate(val(sheet, `G${r}`)), to_workshop: "x" }, typeof rawPct === "number" ? Math.round(rawPct * 1000) / 10 : null)];
  }) : [];
  const plan = hasTab ? Array.from({ length: 10 }, (_, i) => 166 + i).filter(r => Number.isInteger(val(sheet, `B${r}`)) && text(val(sheet, `C${r}`)))
    .map(r => row(sheet, r, { content: text(val(sheet, `C${r}`)), timing: isoDate(val(sheet, `K${r}`)) })) : [];
  const cutoffMatch = text(val(sheet, "H5")).match(/ngày\s+(\d+)\s+tháng\s+(\d+)\s+năm\s+(\d{4})/i);
  return {
    id: reportId(week), org_unit_id: WORKSHOP, iso_week: week, week_start: weekMonday(week), status: "draft", source: "xlsx", sheet_checksum: checksum,
    cutoff_date: cutoffMatch ? `${cutoffMatch[3]}-${cutoffMatch[2].padStart(2, "0")}-${cutoffMatch[1].padStart(2, "0")}` : null,
    data: { workshopHistory: { source, pm, sc, notOk, resolved, projects, plan,
      ...(n === 50 ? { annualPm, annualScdx, annualBacklog: integer("TONDONG SCĐX", "H3"), annualResolved: integer("Data", "D48"),
        outstanding: Array.from({length: 8}, (_,i) => 4 + i).map(r => ["B","C","D","E","F"].map(c => text(val("TONDONG SCĐX", `${c}${r}`)))) } : {}) }, journal: journalRows }
  };
}

const incoming = [...journal.entries()].sort(([a], [b]) => a - b).map(([n, rows]) => makeReport(n, rows));
const closing = incoming.at(-1).data.workshopHistory;
assert.equal(incoming.at(-1).iso_week, LAST);
assert.equal(closing.pm.weeklyDone, integer("Data", "C23"));
assert.equal(closing.pm.done, annualPm.at(-1).done);
assert.equal(closing.pm.planned, annualPm.at(-1).planned);
assert.equal(closing.sc.passed + closing.sc.failed, closing.sc.total);
assert.equal(closing.notOk.length, closing.sc.failed);
console.log(JSON.stringify({ weeks: incoming.length, journal: [...journal.values()].flat().length, monthlyPm: annualPm.length, monthlyScdx: annualScdx.length,
  week50: { pm: closing.pm, scdx: closing.sc }, missingWeeks: Array.from({length: 50}, (_, i) => i + 1).filter(n => !journal.has(n)) }));
if (!process.argv.includes("--apply")) process.exit(0);

nextEnv.loadEnvConfig(process.cwd());
const configPath = process.env.BDTT_SERVER_CONFIG_PATH;
const config = process.env.BDTT_SERVER_CONFIG_JSON || (configPath ? fs.readFileSync(configPath, "utf8") : "");
const setting = key => {
  const match = config.match(new RegExp('"'+key+'"\\s*:\\s*("(?:[^"\\\\]|\\\\.)*")'));
  return match ? JSON.parse(match[1]) : null;
};
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE || process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || setting("service_role");
const ref = key?.includes(".") ? JSON.parse(Buffer.from(key.split(".")[1], "base64url")).ref : null;
const url = [process.env.SUPABASE_URL, process.env.SUPABASE_PROJECT_URL, process.env.NEXT_PUBLIC_SUPABASE_URL, setting("supabase_url"), setting("url"), ref && `https://${ref}.supabase.co`].find(value => /^https?:/.test(value ?? ""));
assert(url && key, "Missing server database credentials.");
const db = createClient(url, key, { auth: {persistSession:false, autoRefreshToken:false} });
async function check(query) {
  const { data, error } = await query;
  if (error) throw Error(`${error.code}: ${error.message}`);
  return data;
}
const select = () => db.from("wr_reports").select("*").gte("iso_week", `${YEAR}-W01`).lte("iso_week", `${YEAR}-W51`).order("iso_week").order("org_unit_id").limit(500);
const before = await check(select());
const existing = before.filter(r => r.org_unit_id === WORKSHOP && r.iso_week <= LAST);
for (const saved of existing) {
  const expected = incoming.find(r => r.iso_week === saved.iso_week);
  if (!expected || saved.id !== expected.id || saved.sheet_checksum !== checksum || saved.status !== "draft") throw Error(`Existing workshop report at ${saved.iso_week}; no rows overwritten.`);
  assert.deepEqual(saved.data, expected.data);
}
const pending = incoming.filter(r => !existing.some(saved => saved.id === r.id));
const backupDir = fs.mkdtempSync(path.join(process.env.LOCALAPPDATA, "BDTT_Webapp", "backups", "workshop-history-2026-"));
const backupFile = path.join(backupDir, "before.json");
fs.writeFileSync(backupFile, JSON.stringify(before));
const restoreTool = path.join(process.env.LOCALAPPDATA, "BDTT_Webapp", "db-tools", "node_modules", "@electric-sql", "pglite", "dist", "index.js");
const { PGlite } = await import(pathToFileURL(restoreTool));
const staging = new PGlite();
try {
  const schema = fs.readFileSync("supabase/migrations/20261209002000_xuong_bao_cao_tuan.sql", "utf8").split("-- KH/TH BDĐK")[0];
  await staging.exec("create table core_org_units(id text primary key); create table core_employees(id text primary key);");
  for (const id of new Set([...before.map(r => r.org_unit_id), WORKSHOP])) await staging.query("insert into core_org_units values ($1)", [id]);
  for (const id of new Set(before.flatMap(r => [r.synced_by, r.created_by, r.updated_by]).filter(Boolean))) await staging.query("insert into core_employees values ($1)", [id]);
  await staging.exec(`${schema}\nalter table wr_reports
    add column bddk_groups jsonb, add column next_week_leaves jsonb,
    add column bddk_kh int, add column bddk_th int, add column scdx_total int,
    add column scdx_dat int, add column scdx_chua_dat int, add column scdx_theo_doi int,
    add column comment text, add column proposal text, add column proposal_to_xuong boolean,
    add column sent_at timestamptz, add column sent_by text, add column received_at timestamptz,
    add column received_by text, add column returned_at timestamptz, add column returned_by text, add column return_reason text;`);
  const archived = JSON.parse(fs.readFileSync(backupFile, "utf8"));
  await staging.query("insert into wr_reports select * from jsonb_populate_recordset(null::wr_reports,$1::jsonb)", [JSON.stringify(archived)]);
  for (const r of pending) {
    await staging.query("insert into wr_reports (id,org_unit_id,iso_week,week_start,status,source,sheet_checksum,cutoff_date,data) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
      [r.id, r.org_unit_id, r.iso_week, r.week_start, r.status, r.source, r.sheet_checksum, r.cutoff_date, JSON.stringify(r.data)]);
  }
  await staging.query("delete from wr_reports where org_unit_id=$1 and sheet_checksum=$2 and id=any($3::uuid[])", [WORKSHOP, checksum, pending.map(r => r.id)]);
  const {rows:[{reports}]} = await staging.query("select coalesce(jsonb_agg(r order by iso_week,org_unit_id),'[]'::jsonb) as reports from (select * from wr_reports) r");
  const normalize = rows => rows.map(r => Object.fromEntries(Object.entries(r).map(([key, value]) => [key, key.endsWith("_at") && value ? value.replace(/Z$/, "+00:00") : value])));
  try { assert.deepEqual(normalize(reports), normalize(archived)); }
  catch { throw Error("Restored backup differs from the production readback; no rows written."); }
} finally { await staging.close(); }
console.log(`Backup restored and import rollback verified in local PostgreSQL: ${backupDir}`);

if (pending.length) await check(db.from("wr_reports").upsert(pending, {onConflict:"org_unit_id,iso_week",ignoreDuplicates:true}));
const after = await check(select());
for (const r of incoming) {
  const saved = after.find(s => s.id === r.id);
  for (const name of Object.keys(r)) assert.deepEqual(saved?.[name], r[name], `${r.iso_week} ${name}`);
}
assert.deepEqual(after.filter(r => r.org_unit_id !== WORKSHOP), before.filter(r => r.org_unit_id !== WORKSHOP));
const ids = incoming.map(r => r.id);
const action = "import_workshop_history";
const logged = await check(db.from("core_audit_log").select("entity_id").eq("entity", "wr_reports").eq("action", action).in("entity_id", ids));
const audit = incoming.filter(r => !logged.some(item => item.entity_id === r.id)).map(r => ({ entity: "wr_reports", entity_id: r.id, action, reason: source,
  new_value: { week: r.iso_week, source, checksum, rows: r.data.journal.length } }));
if (audit.length) await check(db.from("core_audit_log").insert(audit));
console.log(`Verified ${incoming.length} workshop weeks, ${pending.length} inserted, ${audit.length} audit entries added.`);
