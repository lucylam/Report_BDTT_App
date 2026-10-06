import { NextResponse } from "next/server";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { loadBdttAbnormalities, loadBdttSnapshot } from "@/lib/api/bdttSnapshot";
import { getAuthenticatedDataAdmin } from "@/lib/api/session";
import { isTrialRunContextCurrent } from "@/lib/api/demoMode";
import { buildFullDataSheetRangeValues } from "@/lib/excel/exporter";
import { buildAbnormalitySheetValues, compareAbnormalitySheet } from "@/lib/google/abnormalities";
import {
  computeSheetChecksum,
  getAbnormalitySheetName,
  readDataSheetValues,
  syncAbnormalitySheetValues,
  syncFullDataSheetValues
} from "@/lib/google/sheets";
import { compareSheetSnapshot } from "@/lib/google/snapshot";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { resolveWritableCampaign } from "@/lib/api/campaigns";

export const runtime = "nodejs";
export const maxDuration = 60;

interface SyncBody {
  readonly action?: "preview" | "apply";
  readonly expectedChecksum?: string;
  readonly expectedTrialRunId?: string | null;
  readonly campaignId?: string;
  readonly campaignVersion?: number;
}

const errorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

export const POST = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) {
    return errorResponse(forbiddenOriginMessage, 403);
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) return errorResponse("Chưa cấu hình Supabase server cho đồng bộ DATA.", 503);
  const auth = await getAuthenticatedDataAdmin(request, supabase);
  if (!auth.ok) return errorResponse(auth.error, auth.status);

  const body = (await request.json().catch(() => ({}))) as SyncBody;
  const action = body.action ?? "preview";
  if (action !== "preview" && action !== "apply") {
    return errorResponse("Thao tác đồng bộ không hợp lệ.", 400);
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
    return errorResponse(error instanceof Error ? error.message : "Campaign không hợp lệ.", Number((error as { status?: number }).status) || 409);
  }

  try {
    const [data, sheetRows, latestSuccessResult, latestRunResult] = await Promise.all([
      loadBdttSnapshot(supabase, campaign.id),
      readDataSheetValues("A3:AG"),
      supabase
        .from("google_sheet_sync_runs")
        .select("checksum, completed_at, row_count")
        .eq("campaign_id", campaign.id)
        .eq("run_type", "outbound")
        .eq("status", "success")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("google_sheet_sync_runs")
        .select("status, error_message, created_at")
        .eq("campaign_id", campaign.id)
        .eq("run_type", "outbound")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    ]);
    if (latestSuccessResult.error) throw new Error(latestSuccessResult.error.message);
    if (latestRunResult.error) throw new Error(latestRunResult.error.message);
    if (data.tasks.length === 0) {
      return errorResponse("Database chưa có task. Hãy khởi tạo từ Google Sheet trước.", 409);
    }
    const trialRunId = data.trialRun?.id ?? null;
    const trialRunName = data.trialRun?.name ?? null;
    const abnormalitySheetName = getAbnormalitySheetName();
    const [abnormalities, abnormalitySheetRows] = await Promise.all([
      loadBdttAbnormalities(supabase, trialRunId, campaign.id),
      readDataSheetValues("A1:P", {
        sheetName: abnormalitySheetName,
        allowMissingSheet: true
      })
    ]);
    if (
      action === "apply" &&
      !isTrialRunContextCurrent(body.expectedTrialRunId, trialRunId)
    ) {
      return errorResponse(
        "Demo Mode đã thay đổi sau lúc xem trước. Hãy tải lại preview trước khi đồng bộ.",
        409
      );
    }

    const rangeValues = buildFullDataSheetRangeValues(data, sheetRows.length);
    const abnormalityValues = buildAbnormalitySheetValues(
      abnormalities,
      data.tasks,
      data.profiles
    );
    const checksum = computeSheetChecksum([
      ["# DATA"],
      ...rangeValues.values,
      [`# ${abnormalitySheetName}`],
      ...abnormalityValues
    ]);
    const stats = {
      ...compareSheetSnapshot(
        rangeValues.values,
        sheetRows,
        data.tasks.filter((task) => task.taskSource === "ad_hoc").length
      ),
      abnormalities: compareAbnormalitySheet(abnormalityValues, abnormalitySheetRows)
    };
    const abnormalityClearRange = `A1:P${Math.max(
      abnormalityValues.length,
      abnormalitySheetRows.length,
      1
    )}`;
    const lastSuccess = latestSuccessResult.data as {
      checksum?: string;
      completed_at?: string;
      row_count?: number;
    } | null;
    const latestRun = latestRunResult.data as {
      status?: string;
      error_message?: string;
      created_at?: string;
    } | null;
    const auditStats = {
      ...stats,
      mode: trialRunId ? "trial" : "live",
      trialRunId,
      trialRunName
    };

    if (action === "preview") {
      const latestRunAt = latestRun?.created_at ?? "";
      const status =
        latestRun?.status === "failed" && latestRunAt > (lastSuccess?.completed_at ?? "")
          ? "failed"
          : lastSuccess?.checksum === checksum
            ? "synced"
            : lastSuccess
              ? "pending"
              : "never";
      return NextResponse.json({
        ok: true,
        action,
        checksum,
        stats,
        range: rangeValues.clearRange,
        abnormalityRange: abnormalityClearRange,
        abnormalitySheetName,
        status,
        trialRunId,
        trialRunName,
        lastSyncedAt: lastSuccess?.completed_at,
        lastError: status === "failed" ? latestRun?.error_message : undefined
      });
    }

    if (!body.expectedChecksum || body.expectedChecksum !== checksum) {
      return errorResponse(
        "Dữ liệu đã thay đổi sau lúc xem trước. Hãy tải lại preview trước khi đồng bộ.",
        409
      );
    }

    try {
      const abnormalityResult = await syncAbnormalitySheetValues(abnormalityValues, {
        clearRange: abnormalityClearRange,
        updateRange: "A1",
        sheetName: abnormalitySheetName
      });
      const dataResult = await syncFullDataSheetValues(rangeValues.values, {
        clearRange: rangeValues.clearRange,
        updateRange: rangeValues.range
      });
      const completedAt = new Date().toISOString();
      const { error: logError } = await supabase.from("google_sheet_sync_runs").insert({
        campaign_id: campaign.id,
        run_type: "outbound",
        status: "success",
        checksum,
        actor_id: auth.profile.id,
        row_count: rangeValues.values.length + abnormalities.length,
        stats: auditStats,
        completed_at: completedAt
      });
      if (logError) throw new Error(logError.message);
      return NextResponse.json({
        ok: true,
        action,
        checksum,
        stats,
        range: rangeValues.clearRange,
        abnormalityRange: abnormalityClearRange,
        abnormalitySheetName,
        trialRunId,
        trialRunName,
        completedAt,
        ...dataResult,
        abnormalityUpdatedRows: abnormalityResult.updatedRows
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không đồng bộ được Google Sheet.";
      await supabase.from("google_sheet_sync_runs").insert({
        campaign_id: campaign.id,
        run_type: "outbound",
        status: "failed",
        checksum,
        actor_id: auth.profile.id,
        row_count: rangeValues.values.length + abnormalities.length,
        stats: auditStats,
        error_message: message,
        completed_at: new Date().toISOString()
      });
      throw error;
    }
  } catch (error) {
    console.error("[api/google-sheets/sync-data]", error);
    return errorResponse(
      error instanceof Error ? error.message : "Không đồng bộ được Google Sheet DATA.",
      500
    );
  }
};
