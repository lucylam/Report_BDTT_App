import { isAllowedRequestOrigin, forbiddenOriginMessage } from "@/lib/api/security";
import { fiContext, fiDetail, fiOverview, checkFiDb } from "@/lib/xuong/fi/server";
import { createFi, writeFi, fiImages, fiText, fiNumber } from "@/lib/xuong/fi/write";
import { buildFiMatrix } from "@/lib/xuong/fi/dashboard";
import { getXuongToday } from "@/lib/xuong/permissions";
import { FiWriteError, invalidFi } from "@/lib/xuong/fi/writePlan";

type Params = { params: Promise<{ parts?: string[] }> };
const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
async function handle(request: Request, { params }: Params) {
  try {
    const method = request.method;
    if (method !== "GET" && !isAllowedRequestOrigin(request))
      throw new FiWriteError(403, forbiddenOriginMessage);
    const ctx = await fiContext(request);
    const parts = (await params).parts ?? [],
      [kind, id, child] = parts;
    const url = new URL(request.url),
      query = url.searchParams;
    const isForm = child === "images";
    let body: Record<string, unknown> = {};
    if (["POST", "PATCH"].includes(method) && !isForm) {
      const value = await request.json().catch(() => invalidFi("Nội dung JSON không hợp lệ."));
      if (!value || typeof value !== "object" || Array.isArray(value))
        return invalidFi("Biểu mẫu không hợp lệ.");
      body = value;
    }
    const year = () => fiNumber(query.get("year") ?? getXuongToday().slice(0, 4), 2000, 2100);
    if (method === "GET" && !kind) return json({ ok: true, ...(await fiOverview(ctx, year())) });
    if (method === "GET" && kind === "export" && parts.length === 1) {
      const selectedYear = year();
      const data = await fiOverview(ctx, selectedYear);
      const xlsx = await import("xlsx");
      const book = xlsx.utils.book_new();
      const matrix = buildFiMatrix(
        data.items,
        data.assessments,
        data.allocations,
        selectedYear,
        getXuongToday()
      );
      xlsx.utils.book_append_sheet(
        book,
        xlsx.utils.aoa_to_sheet([
          ["Tổ", "Tháng", "Đăng ký", "KHMT", "Định mức"],
          ...matrix.map((c) => [c.org_unit_id, c.month, c.registered_count, c.khmt_count, c.required_count])
        ]),
        "Ma trận"
      );
      const rows = data.items.filter(
        (i) => i.status !== "draft" && (i.registration_year === selectedYear || i.khmt_year === selectedYear)
      );
      xlsx.utils.book_append_sheet(
        book,
        xlsx.utils.aoa_to_sheet([
          ["Mã FI", "Sáng kiến", "Tác giả", "Đơn vị", "Trạng thái", "Tháng đăng ký", "Tháng KHMT"],
          ...rows.map((i) => [
            i.sk_code,
            i.title,
            i.author_name,
            i.org_unit_id,
            i.status,
            i.registration_month,
            i.khmt_month
          ])
        ]),
        "Sáng kiến"
      );
      return new Response(xlsx.write(book, { type: "buffer", bookType: "xlsx" }), {
        headers: {
          "Cache-Control": "private, no-store",
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="FI-${selectedYear}.xlsx"`
        }
      });
    }
    if (kind === "allocation" && parts.length === 1 && (method === "GET" || method === "POST")) {
      const input = method === "GET" ? Object.fromEntries(query) : body;
      if (
        method === "POST" &&
        (!Array.isArray(input.selected_sk_ids) ||
          input.selected_sk_ids.length > 3 ||
          input.selected_sk_ids.some((i) => typeof i !== "string"))
      )
        return invalidFi("Danh sách phân bổ không hợp lệ.");
      const result = await ctx.supabase.rpc("fi_allocate_month", {
        p_actor: ctx.actor.employeeId,
        p_unit: fiText(input.org_unit_id, 20),
        p_year: fiNumber(input.year, 2020, 2100),
        p_month: fiNumber(input.month, 1, 12),
        p_selected: method === "POST" ? input.selected_sk_ids : null,
        p_preview_token: method === "POST" ? fiText(input.preview_token, 64) : null
      });
      checkFiDb(result.error);
      return json({ ok: true, ...result.data });
    }
    if (kind === "period" && parts.length === 1 && method === "POST") {
      const result = await ctx.supabase.rpc("fi_update_period", {
        p_actor: ctx.actor.employeeId,
        p_unit: fiText(body.org_unit_id, 20),
        p_year: fiNumber(body.year, 2000, 2100),
        p_month: fiNumber(body.month, 1, 12),
        p_revision: fiNumber(body.revision, 0, 2147483647),
        p_action: fiText(body.action, 20),
        p_assessment: body.action === "assessment" ? fiText(body.assessment, 20) : null
      });
      checkFiDb(result.error);
      return json({ ok: true });
    }
    if (method === "GET" && parts.length === 1) return json({ ok: true, ...(await fiDetail(ctx, kind)) });
    if (kind === "items") {
      if (parts.length === 1 && method === "POST")
        return json(
          { ok: true, ...(await createFi(ctx, body, request.headers.get("Idempotency-Key"))) },
          201
        );
      if (parts.length === 2 && ["PATCH", "DELETE"].includes(method))
        return json({
          ok: true,
          ...(await writeFi(
            ctx,
            id,
            method === "DELETE" ? "delete" : "edit",
            method === "DELETE" ? { revision: query.get("revision") } : body
          ))
        });
      if (parts.length === 3 && child === "images" && ["POST", "DELETE"].includes(method))
        return json({ ok: true, ...(await fiImages(request, ctx, id)) });
      if (parts.length === 3 && child === "actions" && method === "POST") {
        const action = fiText(body.action, 32);
        if (
          ![
            "submit",
            "cancel",
            "request_info",
            "review",
            "approve",
            "reject",
            "defer",
            "complete",
            "assign_khmt",
            "unassign_khmt",
            "execution"
          ].includes(action)
        )
          return invalidFi("Thao tác không hợp lệ.");
        return json({ ok: true, ...(await writeFi(ctx, id, action, body)) });
      }
    }
    return json({ ok: false, error: "Không tìm thấy chức năng FI." }, 404);
  } catch (error) {
    return error instanceof FiWriteError
      ? json({ ok: false, error: error.message }, error.status)
      : json({ ok: false, error: "Không xử lý được yêu cầu FI." }, 500);
  }
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
