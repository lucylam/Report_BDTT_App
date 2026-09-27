import { NextResponse } from "next/server";
import { loadBdttSnapshot } from "@/lib/api/bdttSnapshot";
import { getAuthenticatedAccount } from "@/lib/api/session";
import {
  buildStyledExportWorkbookBytes,
  EXCEL_EXPORT_MIME_TYPE
} from "@/lib/excel/styledWorkbook";
import { getScopedAppData, isGlobalReadOnlyAccount } from "@/lib/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export const GET = async (request: Request): Promise<NextResponse> => {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Chưa cấu hình Supabase cho xuất Excel." }, { status: 503 });
  const auth = await getAuthenticatedAccount(request, supabase);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (isGlobalReadOnlyAccount(auth.account)) {
    return NextResponse.json(
      { error: "Tài khoản guest không có quyền xuất dữ liệu." },
      { status: 403 }
    );
  }
  try {
    const snapshot = await loadBdttSnapshot(supabase);
    const scoped = getScopedAppData(snapshot, { ...auth.account, id: auth.profile.id });
    const buffer = buildStyledExportWorkbookBytes(scoped);
    const date = new Date().toISOString().slice(0, 10);
    return new NextResponse(Uint8Array.from(buffer).buffer, {
      headers: {
        "content-type": EXCEL_EXPORT_MIME_TYPE,
        "content-disposition": `attachment; filename="bdtt-${auth.account.username}-${date}.xlsx"`,
        "cache-control": "private, no-store"
      }
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Không xuất được Excel." },
      { status: 500 }
    );
  }
};
