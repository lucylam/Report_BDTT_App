import type { buildFiMatrix } from "@/lib/xuong/fi/dashboard";
import type { BadgeTone } from "@/components/ui/Badge";

export const API = "/api/xuong/fi";
export const units: Record<string, string> = {
  tbch: "TBCH",
  tbdl: "TBĐL",
  tbhtdk: "TBHTĐK",
  tructa: "TCĐK",
  nvx: "XQL"
};
export const statuses: Record<string, string> = {
  draft: "Bản nháp",
  submitted: "Chờ xét duyệt",
  need_more_info: "Cần bổ sung",
  reviewed: "Đã thẩm định",
  approved: "Đã duyệt",
  rejected: "Từ chối",
  deferred: "Xem xét sau",
  cancelled: "Đã hủy",
  completed: "Hoàn thành"
};
export const executionLabels: Record<string, string> = {
  in_progress: "Đang thực hiện",
  paused: "Tạm dừng",
  completed: "Đã hoàn thành",
  auto_completed: "Hoàn thành tự động"
};
export const actionNames: Record<string, string> = {
  submit: "Gửi xét duyệt",
  cancel: "Hủy sáng kiến",
  request_info: "Yêu cầu bổ sung",
  review: "Xác nhận thẩm định",
  approve: "Phê duyệt",
  reject: "Từ chối",
  defer: "Xem xét sau",
  complete: "Xác nhận hoàn thành"
};
export const statusTone: Record<string, BadgeTone> = {
  submitted: "info",
  approved: "success",
  completed: "success",
  rejected: "danger",
  deferred: "warning",
  need_more_info: "warning",
  reviewed: "primary"
};
export interface FiSummary {
  id: string;
  sk_code: string;
  title: string;
  status: string;
  revision: number;
  org_unit_id: string;
  author_employee_id: string | null;
  author_name: string;
  created_by: string | null;
  created_at: string;
  registration_month: number;
  registration_year: number;
  execution_status: string | null;
  consider_for_khmt: boolean;
  khmt_month: number | null;
  khmt_year: number | null;
}
export interface FiOverview {
  guards: { org_unit_id: string; year: number; month: number; is_locked: boolean; revision: number }[];
  authors: { id: string; full_name: string; org_unit_id: string }[];
  role: string;
  employee_id: string;
  org_unit_id: string | null;
  items: FiSummary[];
  assessments: Parameters<typeof buildFiMatrix>[1];
  allocations: Parameters<typeof buildFiMatrix>[2];
}
export interface FiDetail {
  item: FiSummary & {
    content_description: string;
    completion_plan: string;
    execution_note: string | null;
    is_historical_import: boolean;
    fi_coordinator_comments: string | null;
    workshop_leader_conclusion: string | null;
    decision_note: string | null;
    status_history: {
      changed_at?: string;
      changed_by?: string;
      changed_by_name?: string;
      from_status?: string;
      to_status?: string;
      reason?: string;
    }[];
  };
  images: { id: string; file_name: string; stage: string; uploaded_by: string; signed_url: string | null }[];
  audit: { id: string; created_at: string; action: string; actor: string; actor_name?: string }[];
}

export const fiActor = (data: FiOverview) => ({
  role: data.role,
  employeeId: data.employee_id,
  unitId: data.org_unit_id
});
export const isCounted = (item: FiSummary): boolean => ["approved", "completed"].includes(item.status);
export const asDate = (iso?: string): string => {
  if (!iso || Number.isNaN(Date.parse(iso))) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh"
  }).format(new Date(iso));
};
export const fold = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase().trim();

export async function fiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(API + path, { cache: "no-store", ...init });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) throw new Error(result?.error || "Không thể kết nối tới module FI.");
  return result as T;
}

export function jsonBody(method: string, body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

export const canRegister = (role: string): boolean =>
  ["staff", "team_account", "fi_coordinator", "fi_admin"].includes(role);
export const isReviewer = (role: string): boolean => role === "fi_admin" || role === "fi_coordinator";
export const pendingStatuses = ["submitted", "reviewed", "need_more_info"];
export const isPending = (item: Pick<FiSummary, "status">): boolean => pendingStatuses.includes(item.status);
export const isMine = (item: Pick<FiSummary, "author_employee_id" | "created_by">, employeeId: string): boolean =>
  item.author_employee_id === employeeId || item.created_by === employeeId;
