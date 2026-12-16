/**
 * Module FI trong Chế độ Test: chạy 100% cục bộ (localStorage + bộ nhớ trình duyệt).
 * Dữ liệu mẫu là sáng kiến giả lập, không đọc/ghi bảng fi_* thật trên Supabase.
 */
import { canCreateFi, fiAllowedActions, fiNextStatus, type FiWorkflowActor } from "@/lib/xuong/fi/workflow";
import { getXuongToday } from "@/lib/xuong/permissions";
import { SEED_PERSONNEL_ROWS } from "@/lib/xuong/testPersonas";
import type { XuongActor } from "@/lib/xuong/types";

export const TEST_FI_DB_KEY = "xuong_test_fi_v1";

interface HistoryRow {
  changed_at: string;
  changed_by: string;
  changed_by_name: string;
  from_status?: string;
  to_status: string;
  reason?: string;
  comments?: Record<string, unknown>;
}
interface TestFiItem {
  id: string;
  sk_code: string;
  title: string;
  status: string;
  revision: number;
  org_unit_id: string;
  author_employee_id: string;
  author_name: string;
  created_by: string;
  created_at: string;
  completion_plan: string;
  completed_at: string | null;
  registration_month: number;
  registration_year: number;
  execution_status: string | null;
  execution_note: string | null;
  consider_for_khmt: boolean;
  khmt_month: number | null;
  khmt_year: number | null;
  content_description: string;
  is_historical_import: boolean;
  fi_coordinator_comments: string | null;
  workshop_leader_conclusion: string | null;
  decision_note: string | null;
  status_history: HistoryRow[];
}
interface TestFiFile {
  id: string;
  sk_id: string;
  file_name: string;
  file_size: number;
  stage: string;
  uploaded_by: string;
}
interface TestFiAudit {
  id: string;
  sk_id: string;
  created_at: string;
  action: string;
  actor: string;
  actor_name: string;
}
interface TestFiDb {
  seq: number;
  items: TestFiItem[];
  files: TestFiFile[];
  audit: TestFiAudit[];
  assessments: { org_unit_id: string; year: number; month: number; assessment: string }[];
  allocations: {
    org_unit_id: string;
    year: number;
    month: number;
    assessment: string;
    status: string;
    required_count: number;
  }[];
  guards: { org_unit_id: string; year: number; month: number; is_locked: boolean; revision: number }[];
}

const jsonRes = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const fail = (error: string, status = 400): Response => jsonRes({ ok: false, error }, status);

const UNIT_CODES: Record<string, string> = { tbch: "TBCH", tbdl: "TBDL", tbhtdk: "TBHTDK", tructa: "TCDK", nvx: "XQL" };
const TEAMS = ["tbch", "tbhtdk", "tbdl", "tructa"] as const;
const NAMES = new Map(SEED_PERSONNEL_ROWS.employees.map((e) => [e.id, e.full_name]));
const UNIT_OF = new Map(SEED_PERSONNEL_ROWS.assignments.map((a) => [a.employee_id, a.org_unit_id]));

/** Vai FI của người đang đóng vai: tổng hợp = điều phối FI (fi_admin), Quản đốc = fi_coordinator, còn lại = staff. */
export const testFiRole = (actor: XuongActor): string =>
  actor.roles.some((r) => r.role === "admin") ? "fi_admin" : actor.roles.some((r) => r.role === "manager") ? "fi_coordinator" : "staff";

const SAMPLE_TITLES = [
  "Lắp thêm bộ chống sét lan truyền cho tủ I/O hiện trường",
  "Chuẩn hoá mẫu phiếu hiệu chuẩn transmitter áp suất",
  "Cải tạo giá đỡ cảm biến mức để dễ tháo lắp khi bảo dưỡng",
  "Viết công cụ tự đối chiếu danh sách alarm giữa DCS và tài liệu",
  "Bổ sung đèn báo trạng thái nguồn cho tủ phân phối 24 VDC",
  "Thiết kế bộ gá thử van điều khiển tại xưởng",
  "Số hoá sổ giao ca bằng biểu mẫu điện tử",
  "Tối ưu trình tự kiểm tra định kỳ vòng điều khiển lưu lượng",
  "Làm bộ cáp chuyển đổi để kiểm tra nhanh tín hiệu HART",
  "Lắp tấm che mưa cho hộp đấu dây ngoài trời",
  "Lập bảng tra nhanh mã lỗi biến tần cho ca trực",
  "Cải tiến cách đánh dấu cáp để tra cứu nhanh khi sự cố"
];
const SAMPLE_CONTENT =
  "1. Hiện trạng: (dữ liệu mẫu cho Chế độ Test)\n2. Giải pháp: mô tả ngắn giải pháp cải tiến.\n3. Hiệu quả dự kiến: giảm thời gian thao tác, tăng an toàn.";

const pad = (n: number) => String(n).padStart(2, "0");
const ddmmyyyy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

const authorsOf = (unit: string) =>
  SEED_PERSONNEL_ROWS.assignments.filter((a) => a.org_unit_id === unit).map((a) => a.employee_id);

const buildSeed = (): TestFiDb => {
  const today = getXuongToday();
  const year = Number(today.slice(0, 4));
  const thisMonth = Number(today.slice(5, 7));
  const db: TestFiDb = { seq: 0, items: [], files: [], audit: [], assessments: [], allocations: [], guards: [] };
  let t = 0;
  TEAMS.forEach((unit, u) => {
    const people = authorsOf(unit);
    const counters: Record<number, number> = {};
    for (let month = 1; month <= thisMonth; month++) {
      const count = (month + u) % 3 === 0 ? 0 : (month + u) % 4 === 0 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const author = people[(month * 3 + k + u) % people.length];
        const n = (counters[month] = (counters[month] ?? 0) + 1);
        const createdAt = `${year}-${pad(month)}-${pad(5 + k * 7)}T08:00:00+07:00`;
        const recent = month >= thisMonth - 1;
        const status = recent ? (k === 0 ? "submitted" : "reviewed") : month % 5 === 0 ? "rejected" : "approved";
        const done = status === "approved" && month < thisMonth - 2;
        const planIso = `${year}-${pad(Math.min(12, month + 2))}-15`;
        const id = `test-fi-${unit}-${month}-${k}`;
        const historyName = NAMES.get(author) ?? author;
        const item: TestFiItem = {
          id,
          sk_code: `FI/${pad(month)}/${year}-${UNIT_CODES[unit]}-${pad(n)}`,
          title: SAMPLE_TITLES[t++ % SAMPLE_TITLES.length],
          status,
          revision: 1,
          org_unit_id: unit,
          author_employee_id: author,
          author_name: historyName,
          created_by: author,
          created_at: createdAt,
          completion_plan: `${done ? "Đã hoàn thành" : "Dự kiến hoàn thành"} ${ddmmyyyy(planIso)}`,
          completed_at: done ? `${planIso}T08:00:00+07:00` : null,
          registration_month: month,
          registration_year: year,
          execution_status: status === "approved" ? (done ? "completed" : "in_progress") : null,
          execution_note: null,
          consider_for_khmt: status === "approved" && month < thisMonth,
          khmt_month: status === "approved" && month < thisMonth ? month : null,
          khmt_year: status === "approved" && month < thisMonth ? year : null,
          content_description: SAMPLE_CONTENT,
          is_historical_import: false,
          fi_coordinator_comments: null,
          workshop_leader_conclusion: null,
          decision_note: null,
          status_history: [
            {
              changed_at: createdAt,
              changed_by: author,
              changed_by_name: historyName,
              to_status: "submitted",
              reason: "web_registration",
              comments: { registration_month: month, registration_year: year }
            },
            ...(status === "submitted"
              ? []
              : [
                  {
                    changed_at: `${year}-${pad(month)}-25T09:00:00+07:00`,
                    changed_by: "000101",
                    changed_by_name: NAMES.get("000101") ?? "Quản đốc",
                    from_status: "submitted",
                    to_status: status
                  }
                ])
          ]
        };
        db.items.push(item);
      }
      if (month < thisMonth && month >= 7) {
        db.assessments.push({ org_unit_id: unit, year, month, assessment: (month + u) % 4 === 0 ? "good" : "completed" });
      }
    }
  });
  db.items.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return db;
};

let memoryDb: TestFiDb | null = null;
/** Ảnh/tài liệu tải lên trong phiên chỉ giữ trong bộ nhớ (blob URL), tải lại trang sẽ hiện "Ảnh chưa khả dụng". */
const blobUrls = new Map<string, string>();

const loadDb = (): TestFiDb => {
  if (memoryDb) return memoryDb;
  try {
    const raw = window.localStorage.getItem(TEST_FI_DB_KEY);
    if (raw) return (memoryDb = JSON.parse(raw) as TestFiDb);
  } catch {
    /* hỏng dữ liệu test → nạp lại mẫu */
  }
  return (memoryDb = buildSeed());
};
const saveDb = (db: TestFiDb) => {
  memoryDb = db;
  try {
    window.localStorage.setItem(TEST_FI_DB_KEY, JSON.stringify(db));
  } catch {
    /* hết chỗ localStorage: vẫn giữ trong bộ nhớ */
  }
};

export const resetTestFiCache = (): void => {
  memoryDb = null;
  blobUrls.forEach((url) => URL.revokeObjectURL(url));
  blobUrls.clear();
  if (typeof window !== "undefined") window.localStorage.removeItem(TEST_FI_DB_KEY);
};

const summary = (i: TestFiItem) => ({
  id: i.id,
  sk_code: i.sk_code,
  title: i.title,
  status: i.status,
  revision: i.revision,
  org_unit_id: i.org_unit_id,
  author_employee_id: i.author_employee_id,
  author_name: i.author_name,
  created_by: i.created_by,
  created_at: i.created_at,
  completion_plan: i.completion_plan,
  completed_at: i.completed_at,
  registration_month: i.registration_month,
  registration_year: i.registration_year,
  execution_status: i.execution_status,
  consider_for_khmt: i.consider_for_khmt,
  khmt_month: i.khmt_month,
  khmt_year: i.khmt_year
});

const parsePlan = (plan: unknown): { text: string; date: string | null } => {
  const text = typeof plan === "string" ? plan.trim() : "";
  const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(text);
  return { text, date: m ? `${m[3]}-${m[2]}-${m[1]}` : null };
};

export const handleTestFiRequest = async (
  url: URL,
  method: string,
  init: RequestInit | undefined,
  actor: XuongActor
): Promise<Response> => {
  const role = testFiRole(actor);
  const me: FiWorkflowActor = { role, employeeId: actor.employeeId, unitId: actor.unitId };
  const db = loadDb();
  const parts = url.pathname.replace(/^\/api\/xuong\/fi\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const [kind, id, child] = parts;
  const body = (() => {
    try {
      return (typeof init?.body === "string" ? JSON.parse(init.body) : {}) as Record<string, unknown>;
    } catch {
      return {} as Record<string, unknown>;
    }
  })();
  const now = new Date().toISOString();
  const myName = actor.fullName;
  const log = (skId: string, action: string) =>
    db.audit.unshift({ id: `a${++db.seq}`, sk_id: skId, created_at: now, action, actor: actor.employeeId, actor_name: myName });
  const find = (skId: string | undefined) => db.items.find((i) => i.id === skId);
  const checkRevision = (item: TestFiItem, value: unknown) => {
    if (Number(value) !== item.revision) throw new Error("Sáng kiến vừa được người khác cập nhật. Tải lại rồi thử lại.");
  };

  try {
    if (method === "GET" && !kind) {
      const year = Number(url.searchParams.get("year")) || Number(getXuongToday().slice(0, 4));
      return jsonRes({
        ok: true,
        role,
        employee_id: actor.employeeId,
        org_unit_id: actor.unitId,
        items: db.items
          .filter((i) => i.status !== "draft" || [i.created_by, i.author_employee_id].includes(actor.employeeId))
          .map(summary),
        guards: db.guards.filter((g) => g.year === year),
        assessments: db.assessments.filter((a) => a.year === year),
        allocations: db.allocations.filter((a) => a.year === year),
        authors: SEED_PERSONNEL_ROWS.employees
          .map((e) => ({ id: e.id, full_name: e.full_name, org_unit_id: UNIT_OF.get(e.id) ?? "nvx" }))
          .sort((a, b) => a.full_name.localeCompare(b.full_name, "vi"))
      });
    }
    if (method === "GET" && kind === "export") return fail("Chế độ Test không xuất Excel.", 400);

    if (kind === "allocation" || kind === "period") {
      const input = method === "GET" ? Object.fromEntries(url.searchParams) : body;
      const unit = String(input.org_unit_id ?? "");
      const year = Number(input.year);
      const month = Number(input.month);
      if (kind === "period") {
        if (role !== "fi_admin" && role !== "fi_coordinator") return fail("Không có quyền.", 403);
        let guard = db.guards.find((g) => g.org_unit_id === unit && g.year === year && g.month === month);
        if (!guard) db.guards.push((guard = { org_unit_id: unit, year, month, is_locked: false, revision: 0 }));
        if (body.action === "lock" || body.action === "unlock") {
          if (role !== "fi_admin") return fail("Chỉ điều phối FI được khoá kỳ.", 403);
          guard.is_locked = body.action === "lock";
        } else if (body.action === "assessment") {
          if (guard.is_locked) return fail("Kỳ đã khoá.", 409);
          db.assessments = db.assessments.filter((a) => !(a.org_unit_id === unit && a.year === year && a.month === month));
          db.assessments.push({ org_unit_id: unit, year, month, assessment: String(body.assessment) });
        }
        guard.revision++;
        saveDb(db);
        return jsonRes({ ok: true });
      }
      if (role !== "fi_admin") return fail("Chỉ điều phối FI được phân bổ.", 403);
      const rating = db.assessments.find((a) => a.org_unit_id === unit && a.year === year && a.month === month);
      if (!rating) return fail("Kỳ này chưa có đánh giá tháng.", 409);
      const quota = rating.assessment === "not_completed" ? 0 : rating.assessment === "completed" ? 1 : 3;
      const end = `${year}-${pad(month)}-31`;
      const eligible = db.items
        .filter(
          (i) =>
            i.org_unit_id === unit &&
            ["approved", "completed"].includes(i.status) &&
            i.created_at.slice(0, 10) <= end &&
            ((i.khmt_year === year && i.khmt_month === month) || i.khmt_month === null)
        )
        .sort((a, b) => Number(b.khmt_month === month) - Number(a.khmt_month === month) || a.created_at.localeCompare(b.created_at));
      const selected = eligible.slice(0, quota).map((i) => i.id);
      const released = db.items
        .filter((i) => i.org_unit_id === unit && i.khmt_year === year && i.khmt_month === month && !selected.includes(i.id))
        .map((i) => i.id);
      if (method === "GET")
        return jsonRes({
          ok: true,
          required_count: quota,
          available_count: eligible.length,
          selected_sk_ids: selected,
          released_sk_ids: released,
          can_finalize: eligible.length >= quota,
          preview_token: "test"
        });
      for (const item of db.items) {
        if (selected.includes(item.id)) Object.assign(item, { khmt_year: year, khmt_month: month, consider_for_khmt: true });
        if (released.includes(item.id)) Object.assign(item, { khmt_year: null, khmt_month: null, consider_for_khmt: false });
      }
      db.allocations = db.allocations.filter((a) => !(a.org_unit_id === unit && a.year === year && a.month === month));
      db.allocations.push({ org_unit_id: unit, year, month, assessment: rating.assessment, status: "finalized", required_count: quota });
      saveDb(db);
      return jsonRes({ ok: true });
    }

    if (method === "GET" && parts.length === 1) {
      const item = find(kind);
      if (!item || (item.status === "draft" && ![item.created_by, item.author_employee_id].includes(actor.employeeId)))
        return fail("Không tìm thấy sáng kiến.", 404);
      return jsonRes({
        ok: true,
        item,
        images: db.files
          .filter((f) => f.sk_id === item.id)
          .map((f) => ({ ...f, signed_url: blobUrls.get(f.id) ?? null })),
        audit: db.audit.filter((a) => a.sk_id === item.id)
      });
    }

    if (kind === "items" && parts.length === 1 && method === "POST") {
      if (!canCreateFi(me)) return fail("Không có quyền đăng ký.", 403);
      const title = String(body.title ?? "").trim();
      if (!title) return fail("Nhập tên SK-CTKT.");
      const author = String(body.author_employee_id ?? actor.employeeId);
      const unit = UNIT_OF.get(author) ?? actor.unitId ?? "nvx";
      const month = Number(body.registration_month);
      const year = Number(body.registration_year);
      const prefix = `FI/${pad(month)}/${year}-${UNIT_CODES[unit] ?? "XQL"}-`;
      const n = db.items.filter((i) => i.sk_code.startsWith(prefix)).length + 1;
      const plan = parsePlan(body.completion_plan);
      const done = plan.text.startsWith("Đã hoàn thành");
      const item: TestFiItem = {
        id: `test-fi-new-${++db.seq}`,
        sk_code: prefix + pad(n),
        title,
        status: "draft",
        revision: 1,
        org_unit_id: unit,
        author_employee_id: author,
        author_name: NAMES.get(author) ?? author,
        created_by: actor.employeeId,
        created_at: now,
        completion_plan: plan.text,
        completed_at: done && plan.date ? `${plan.date}T08:00:00+07:00` : null,
        registration_month: month,
        registration_year: year,
        execution_status: done ? "completed" : "in_progress",
        execution_note: null,
        consider_for_khmt: false,
        khmt_month: null,
        khmt_year: null,
        content_description: String(body.content_description ?? ""),
        is_historical_import: false,
        fi_coordinator_comments: null,
        workshop_leader_conclusion: null,
        decision_note: null,
        status_history: []
      };
      db.items.unshift(item);
      log(item.id, "create");
      saveDb(db);
      return jsonRes({ ok: true, id: item.id, revision: item.revision }, 201);
    }

    const item = find(id);
    if (kind === "items" && !item) return fail("Không tìm thấy sáng kiến.", 404);
    if (kind === "items" && item) {
      const allowed = fiAllowedActions(me, item);
      if (parts.length === 2 && method === "PATCH") {
        if (!allowed.includes("edit")) return fail("Không được sửa ở trạng thái này.", 403);
        checkRevision(item, body.revision);
        const plan = parsePlan(body.completion_plan);
        Object.assign(item, {
          title: String(body.title ?? item.title),
          content_description: String(body.content_description ?? item.content_description),
          completion_plan: plan.text || item.completion_plan,
          registration_month: Number(body.registration_month) || item.registration_month,
          registration_year: Number(body.registration_year) || item.registration_year,
          revision: item.revision + 1
        });
        log(item.id, "edit");
        saveDb(db);
        return jsonRes({ ok: true, id: item.id, revision: item.revision });
      }
      if (parts.length === 2 && method === "DELETE") {
        if (!allowed.includes("delete")) return fail("Không được xoá.", 403);
        db.items = db.items.filter((i) => i !== item);
        db.files = db.files.filter((f) => f.sk_id !== item.id);
        saveDb(db);
        return jsonRes({ ok: true });
      }
      if (child === "images" && method === "POST") {
        const form = init?.body instanceof FormData ? init.body : null;
        const file = form?.get("file");
        const stage = String(form?.get("stage") ?? "registration");
        const need = stage === "completion" ? "image_completion" : "image_registration";
        if (!allowed.includes(need) && !(stage === "document" && (allowed.includes("image_registration") || allowed.includes("image_completion"))))
          return fail("Không được thêm tệp ở trạng thái này.", 403);
        if (!(file instanceof Blob)) return fail("Chọn tệp.");
        checkRevision(item, form?.get("revision"));
        const fileId = `f${++db.seq}`;
        blobUrls.set(fileId, URL.createObjectURL(file));
        db.files.push({
          id: fileId,
          sk_id: item.id,
          file_name: file instanceof File ? file.name : "anh.jpg",
          file_size: file.size,
          stage,
          uploaded_by: actor.employeeId
        });
        item.revision++;
        log(item.id, stage === "document" ? "upload_document" : "upload_image");
        saveDb(db);
        return jsonRes({ ok: true, revision: item.revision });
      }
      if (child === "images" && method === "DELETE") {
        checkRevision(item, url.searchParams.get("revision"));
        const fileId = url.searchParams.get("image_id");
        db.files = db.files.filter((f) => f.id !== fileId);
        item.revision++;
        log(item.id, "delete_image");
        saveDb(db);
        return jsonRes({ ok: true, revision: item.revision });
      }
      if (child === "actions" && method === "POST") {
        const action = String(body.action ?? "");
        if (!allowed.includes(action as never)) return fail("Không được thực hiện thao tác này.", 403);
        checkRevision(item, body.revision);
        const reason = String(body.reason ?? "").trim();
        if (["reject", "defer", "cancel", "request_info"].includes(action) && !reason) return fail("Nhập ghi chú.");
        if (action === "assign_khmt")
          Object.assign(item, { khmt_year: Number(body.khmt_year), khmt_month: Number(body.khmt_month), consider_for_khmt: true });
        else if (action === "unassign_khmt") Object.assign(item, { khmt_year: null, khmt_month: null, consider_for_khmt: false });
        else if (action === "execution")
          Object.assign(item, {
            execution_status: String(body.execution_status ?? "in_progress"),
            execution_note: String(body.execution_note ?? "") || null,
            completed_at: body.completion_date ? `${String(body.completion_date)}T08:00:00+07:00` : item.completed_at
          });
        else {
          const next = fiNextStatus(item.status, action);
          if (!next) return fail("Thao tác không hợp lệ.");
          item.status_history.push({
            changed_at: now,
            changed_by: actor.employeeId,
            changed_by_name: myName,
            from_status: item.status,
            to_status: next,
            reason: reason || (item.status === "draft" ? "web_registration" : undefined),
            comments:
              item.status === "draft"
                ? { registration_month: item.registration_month, registration_year: item.registration_year }
                : undefined
          });
          item.status = next;
          if (reason && action !== "submit") item.decision_note = reason;
        }
        item.revision++;
        log(item.id, action);
        saveDb(db);
        return jsonRes({ ok: true, revision: item.revision });
      }
    }
    return fail("Chế độ Test chưa hỗ trợ thao tác này.", 404);
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Lỗi Chế độ Test.", 409);
  }
};

