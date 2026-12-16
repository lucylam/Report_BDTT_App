export const FI_MATRIX_UNITS = ["tbch", "tbdl", "tbhtdk", "tructa"] as const;

export interface MatrixItem {
  org_unit_id: string;
  status: string;
  consider_for_khmt: boolean;
  khmt_year: number | null;
  khmt_month: number | null;
  registration_year?: number | null;
  registration_month?: number | null;
  created_at?: string;
  status_history?: unknown;
}

export interface FiAssessment {
  org_unit_id: string;
  year: number;
  month: number;
  assessment: string;
}

export interface FiAllocation extends FiAssessment {
  required_count: number;
  status: string;
}

const quotaByAssessment = new Map([
  ["not_completed", 0],
  ["completed", 1],
  ["good", 3],
  ["excellent", 3]
]);

export function fiRegistrationPeriod(
  item: Pick<MatrixItem, "registration_year" | "registration_month" | "status_history" | "created_at">
) {
  const first = Array.isArray(item.status_history) ? item.status_history[0] : null;
  const month = Number(item.registration_month ?? first?.comments?.registration_month);
  const year = Number(item.registration_year ?? first?.comments?.registration_year);
  const created = new Date(item.created_at ?? "");
  if (Number.isInteger(month) && month >= 1 && month <= 12) {
    return { month, year: Number.isInteger(year) && year > 0 ? year : created.getUTCFullYear() };
  }
  return { month: created.getUTCMonth() + 1, year: created.getUTCFullYear() };
}

function classify(count: number, required: number | null, future: boolean) {
  let cell_status = "none";
  if (future && count === 0) cell_status = "future";
  else if (count >= 3) cell_status = "good";
  else if (count >= 1) cell_status = "ok";
  else if (required === 0) cell_status = "exempt_zero";

  let allocation_status = "no_report";
  if (required !== null) {
    if (count === required || (required === 0 && count === 1)) allocation_status = "matched";
    else allocation_status = count < required ? "shortage" : "excess";
  } else if (count > 3) allocation_status = "excess";
  else if (count === 0 && !future) allocation_status = "missing_fi";
  return { cell_status, allocation_status };
}

export function buildFiMatrix(
  items: readonly MatrixItem[],
  assessments: readonly FiAssessment[],
  allocations: readonly FiAllocation[],
  year: number,
  todayISO: string
) {
  const byPeriod = new Map<string, { registered: number; khmt: number }>();
  const increment = (unit: string, month: number, kind: "registered" | "khmt") => {
    const key = `${unit}/${month}`;
    const counts = byPeriod.get(key) ?? { registered: 0, khmt: 0 };
    counts[kind]++;
    byPeriod.set(key, counts);
  };
  for (const item of items) {
    if (item.status === "draft") continue;
    const registered = fiRegistrationPeriod(item);
    if (registered.year === year) increment(item.org_unit_id, registered.month, "registered");
    if (
      item.consider_for_khmt &&
      item.khmt_year === year &&
      item.khmt_month !== null &&
      ["approved", "completed"].includes(item.status)
    ) {
      increment(item.org_unit_id, item.khmt_month, "khmt");
    }
  }
  const required = new Map<string, number | null>();
  for (const row of assessments) {
    if (row.year === year)
      required.set(`${row.org_unit_id}/${row.month}`, quotaByAssessment.get(row.assessment) ?? null);
  }
  for (const row of allocations) {
    if (row.year === year && row.status === "finalized")
      required.set(`${row.org_unit_id}/${row.month}`, row.required_count);
  }
  return FI_MATRIX_UNITS.flatMap((org_unit_id) =>
    Array.from({ length: 12 }, (_, index) => {
      const month = index + 1;
      const key = `${org_unit_id}/${month}`;
      const counts = byPeriod.get(key);
      const required_count = required.get(key) ?? null;
      const khmt_count = counts?.khmt ?? 0;
      const future = `${year}-${String(month).padStart(2, "0")}` > todayISO.slice(0, 7);
      return {
        org_unit_id,
        month,
        registered_count: counts?.registered ?? 0,
        khmt_count,
        required_count,
        ...classify(khmt_count, required_count, future)
      };
    })
  );
}
