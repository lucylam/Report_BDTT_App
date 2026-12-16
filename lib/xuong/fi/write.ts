import { createHash, randomUUID } from "node:crypto";
import { getXuongToday } from "@/lib/xuong/permissions";
import { checkFiDb, fiItem, type FiContext } from "./server";
import {
  canCreateFi,
  canDeleteFiImage,
  fiAllowedActions,
  fiNextStatus,
  fiNoteRequired,
  type FiWorkflowItem
} from "./workflow";
import {
  fiExecutionChanges,
  FiWriteError,
  invalidFi,
  fiPlanDate,
  fiPlanDone,
  formatFiPlan
} from "./writePlan";

type Body = Record<string, unknown>;
type Item = Awaited<ReturnType<typeof fiItem>>;
export const fiText = (value: unknown, max: number, required = true) => {
  if ((value == null || value === "") && !required) return "";
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    return invalidFi("Nội dung bị thiếu hoặc vượt độ dài cho phép.");
  return value.trim();
};
export function fiNumber(value: unknown, min: number, max: number) {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+$/.test(value)))
    return invalidFi("Giá trị số không hợp lệ.");
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) return invalidFi("Giá trị ngoài phạm vi cho phép.");
  return n;
}
const actorOf = (ctx: FiContext) => ({
  role: ctx.role,
  employeeId: ctx.actor.employeeId,
  unitId: ctx.actor.unitId
});
const forbidden = (): never => {
  throw new FiWriteError(403, "Bạn chưa có quyền thực hiện thao tác này.");
};
async function persist(
  ctx: FiContext,
  id: string,
  action: string,
  revision: number | null,
  changes: Body,
  reason: string | null,
  comments: Body
) {
  const result = await ctx.supabase.rpc("fi_write_item", {
    p_actor: ctx.actor.employeeId,
    p_role: ctx.role,
    p_unit: ctx.actor.unitId,
    p_id: id,
    p_action: action,
    p_revision: revision,
    p_changes: changes,
    p_reason: reason,
    p_comments: comments
  });
  checkFiDb(result.error);
  return result.data as { id: string; revision: number; removed_paths: string[] };
}
const normalizedPlan = (value: unknown) => {
  const plan = fiText(value, 5000),
    day = fiPlanDate(plan);
  return day && fiPlanDone(plan) && day > getXuongToday() ? formatFiPlan(false, day) : plan;
};

export async function createFi(ctx: FiContext, body: Body, requestKey: string | null) {
  if (!canCreateFi(actorOf(ctx))) return forbidden();
  const key = requestKey ?? randomUUID();
  if (!/^[\w-]{1,90}$/.test(key)) return invalidFi("Mã yêu cầu không hợp lệ.");
  const id =
    "sk-" +
    createHash("sha256")
      .update(ctx.actor.employeeId + "/" + key)
      .digest("hex")
      .slice(0, 32);
  const changes = {
    title: fiText(body.title, 300),
    content_description: fiText(body.content_description, 16000),
    completion_plan: normalizedPlan(body.completion_plan),
    status: "draft",
    author_employee_id: body.author_employee_id ?? ctx.actor.employeeId
  };
  if (!/^\d{6}$/.test(String(changes.author_employee_id))) return invalidFi("Mã tác giả không hợp lệ.");
  const month = fiNumber(body.registration_month, 1, 12),
    year = fiNumber(body.registration_year, 2000, 2100);
  const hash = createHash("sha256")
    .update(JSON.stringify([changes, month, year]))
    .digest("hex");
  return persist(ctx, id, "create", null, changes, null, {
    registration_month: month,
    registration_year: year,
    request_hash: hash
  });
}

function allowed(ctx: FiContext, item: Item, action: string) {
  if (!fiAllowedActions(actorOf(ctx), item as FiWorkflowItem).some((a) => a === action)) forbidden();
}
function expectedRevision(item: Item, value: unknown) {
  const revision = fiNumber(value, 1, 2147483647);
  if (item.revision !== revision) throw new FiWriteError(409, "Sáng kiến đã thay đổi. Hãy tải lại.");
  return revision;
}
export async function writeFi(ctx: FiContext, id: string, action: string, body: Body) {
  const item = await fiItem(ctx, id);
  allowed(ctx, item, action);
  const revision = expectedRevision(item, body.revision);
  const reason = fiText(body.reason, 2000, fiNoteRequired(action)) || null;
  const changes: Body = {},
    comments: Body = { action };
  const now = new Date().toISOString();
  if (action === "edit") {
    changes.title = fiText(body.title, 300);
    changes.content_description = fiText(body.content_description, 16000);
    changes.completion_plan = normalizedPlan(body.completion_plan);
    if (["reviewed", "deferred", "rejected", "need_more_info"].includes(item.status)) {
      changes.status = "submitted";
      changes.submitted_at = now;
    }
  } else if (action === "assign_khmt" || action === "unassign_khmt") {
    const assign = action === "assign_khmt";
    changes.khmt_month = assign ? fiNumber(body.khmt_month, 1, 12) : null;
    changes.khmt_year = assign ? fiNumber(body.khmt_year, 2020, 2100) : null;
    changes.consider_for_khmt = assign;
    changes.is_counted_for_okr = assign;
    Object.assign(comments, changes);
    comments.previous_khmt_month = item.khmt_month;
    comments.previous_khmt_year = item.khmt_year;
  } else if (action === "execution") {
    const execution = fiExecutionChanges(
      {
        status: item.status,
        completion_plan: item.completion_plan,
        completed_at: item.completed_at,
        execution_status: item.execution_status
      },
      body,
      getXuongToday()
    );
    Object.assign(changes, execution, {
      execution_note: fiText(body.execution_note, 2000, body.execution_status === "paused") || null,
      execution_updated_at: now,
      execution_updated_by: ctx.actor.employeeId
    });
    Object.assign(comments, {
      execution_status: changes.execution_status,
      execution_note: changes.execution_note
    });
  } else if (action !== "delete") {
    const next = fiNextStatus(item.status, action);
    if (!next) return invalidFi("Thao tác không hợp lệ.");
    changes.status = next;
    if (action === "submit") changes.submitted_at = now;
    if (action === "review") {
      changes.reviewed_at = now;
      if (reason) changes.fi_coordinator_comments = reason;
    }
    if (action === "approve") changes.approved_at = now;
    if (action === "complete") {
      changes.completed_at = now;
      changes.execution_status = "completed";
      changes.execution_updated_at = now;
      changes.execution_updated_by = ctx.actor.employeeId;
    }
    if (["approve", "defer", "reject", "request_info"].includes(action)) changes.decision_note = reason;
    const publicStatus = ["approved", "completed"].includes(next);
    if (item.is_historical_import) {
      const counted = publicStatus && item.khmt_year != null && item.khmt_month != null;
      Object.assign(changes, { consider_for_khmt: counted, is_counted_for_okr: counted });
    } else if (!publicStatus)
      Object.assign(changes, {
        consider_for_khmt: false,
        is_counted_for_okr: false,
        khmt_month: null,
        khmt_year: null
      });
    if (!publicStatus && ["approved", "completed"].includes(item.status)) {
      changes.approved_at = null;
      changes.execution_status = null;
    }
  }
  const result = await persist(ctx, id, action, revision, changes, reason, comments);
  await removeFiFiles(ctx.supabase, result.removed_paths);
  return result;
}

export async function removeFiFiles(db: FiContext["supabase"], paths: readonly string[] | undefined) {
  if (!paths?.length) return;
  const result = await db.storage.from("fi-images").remove([...paths]);
  if (!result.error)
    await db
      .from("fi_image_cleanup")
      .delete()
      .in("path", [...paths]);
}

function fiImageType(bytes: Buffer) {
  if (bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return ["image/jpeg", "jpg"];
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return ["image/png", "png"];
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP")
    return ["image/webp", "webp"];
  return invalidFi("Chọn ảnh JPEG, PNG hoặc WebP.");
}

const officeTypes: Record<string, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  doc: "application/msword",
  xls: "application/vnd.ms-excel",
  ppt: "application/vnd.ms-powerpoint"
};
/** Nhận PDF, Word, Excel, PowerPoint; kiểm cả chữ ký tệp lẫn đuôi tên. */
export function fiDocumentType(bytes: Buffer, name: string): [string, string] {
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  if (bytes.toString("ascii", 0, 5) === "%PDF-") return ["application/pdf", "pdf"];
  const zip = bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  if (zip && ["docx", "xlsx", "pptx"].includes(ext)) return [officeTypes[ext], ext];
  const ole = bytes.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  if (ole && ["doc", "xls", "ppt"].includes(ext)) return [officeTypes[ext], ext];
  return invalidFi("Chỉ nhận tài liệu PDF, Word, Excel hoặc PowerPoint.");
}
export async function fiImages(request: Request, ctx: FiContext, id: string) {
  const item = await fiItem(ctx, id);
  const url = new URL(request.url);
  if (request.method === "DELETE") {
    const imageId = fiText(url.searchParams.get("image_id"), 120);
    const image = await ctx.supabase
      .from("fi_sk_images")
      .select("stage,uploaded_by")
      .eq("sk_id", id)
      .eq("id", imageId)
      .maybeSingle();
    checkFiDb(image.error);
    if (!image.data) throw new FiWriteError(404, "Không tìm thấy ảnh.");
    if (!canDeleteFiImage(actorOf(ctx), item as FiWorkflowItem, image.data)) return forbidden();
    const result = await persist(
      ctx,
      id,
      "image_delete",
      expectedRevision(item, url.searchParams.get("revision")),
      {},
      null,
      { image_id: imageId }
    );
    await removeFiFiles(ctx.supabase, result.removed_paths);
    return result;
  }
  const form = await request.formData().catch(() => invalidFi("Biểu mẫu ảnh không hợp lệ."));
  const stage = form.get("stage");
  if (stage !== "registration" && stage !== "completion" && stage !== "document")
    return invalidFi("Giai đoạn ảnh không hợp lệ.");
  if (stage === "document") {
    const may = fiAllowedActions(actorOf(ctx), item as FiWorkflowItem);
    if (!may.includes("image_registration") && !may.includes("image_completion")) forbidden();
  } else allowed(ctx, item, "image_" + stage);
  const revision = expectedRevision(item, form.get("revision"));
  const file = form.get("file");
  if (!(file instanceof File) || !file.size || file.size > 10 * 1024 * 1024)
    return invalidFi(stage === "document" ? "Chọn tài liệu tối đa 10 MB." : "Chọn ảnh tối đa 10 MB.");
  const bytes = Buffer.from(await file.arrayBuffer()),
    [mime, ext] = stage === "document" ? fiDocumentType(bytes, file.name) : fiImageType(bytes);
  const imageId = (stage === "document" ? "doc-" : "img-") + randomUUID(),
    path = `sk/${id}/${imageId}.${ext}`;
  const pending = await ctx.supabase
    .from("fi_image_cleanup")
    .insert({ path, remove_after: new Date(Date.now() + 3600_000).toISOString() });
  checkFiDb(pending.error);
  const upload = await ctx.supabase.storage
    .from("fi-images")
    .upload(path, bytes, { contentType: mime, upsert: false });
  checkFiDb(upload.error);
  return persist(ctx, id, "image_add", revision, {}, null, {
    image_id: imageId,
    path,
    name: file.name.slice(0, 255),
    size: file.size,
    mime,
    stage
  });
}
