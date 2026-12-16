import { getXuongToday } from "@/lib/xuong/permissions";

export class FiWriteError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export const invalidFi = (message: string): never => {
  throw new FiWriteError(400, message);
};

const isoDate = (year: number, month: number, day: number): string | null => {
  const value = new Date(Date.UTC(year, month - 1, day));
  return value.getUTCMonth() === month - 1 && value.getUTCDate() === day
    ? value.toISOString().slice(0, 10)
    : null;
};

export const fiPlanDate = (plan: string): string | null => {
  const full = plan.match(/\b(0?[1-9]|[12]\d|3[01])\s*[./-]\s*(0?[1-9]|1[0-2])\s*[./-]\s*(20\d{2})\b/);
  if (full) return isoDate(+full[3], +full[2], +full[1]);
  const month = plan.match(/(?:t|tháng)?\s*(1[0-2]|0?[1-9])\s*[./-]\s*(20\d{2})\b/i);
  if (!month) return null;
  return new Date(Date.UTC(+month[2], +month[1], 0)).toISOString().slice(0, 10);
};

export const fiPlanDone = (plan: string): boolean => {
  const text = plan.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
  return (
    !/(chua thuc hien|chua hoan thanh|du kien|co the thuc hien|se thuc hien)/.test(text) &&
    /\bda\s+(hoan thanh|thuc hien|trien khai|lap)\b|^hoan\s+thanh\b/.test(text)
  );
};

export const fiCompletedAt = (day: string): string => day + "T00:00:00+07:00";
const dayLabel = (day: string): string => day.split("-").reverse().join("/");
export const formatFiPlan = (done: boolean, day: string): string =>
  (done ? "Đã hoàn thành " : "Dự kiến hoàn thành ") + dayLabel(day);

export interface FiScheduleItem {
  status: string;
  completion_plan: string;
  completed_at: string | null;
  execution_status: string | null;
}

export const fiScheduledChange = (item: FiScheduleItem, today: string) => {
  if (["cancelled", "completed"].includes(item.status)) return null;
  const date = item.completed_at
    ? getXuongToday(new Date(item.completed_at))
    : fiPlanDate(item.completion_plan);
  if (!date) return null;
  const alreadyDone = fiPlanDone(item.completion_plan);
  if ((item.completed_at || alreadyDone) && date > today) {
    return {
      action: "completion_auto_planned",
      completion_plan: formatFiPlan(false, date),
      completed_at: null,
      execution_status: "in_progress"
    };
  }
  if (
    !item.completed_at &&
    !alreadyDone &&
    item.status === "approved" &&
    item.execution_status !== "paused" &&
    date <= today
  ) {
    return {
      action: "completion_auto_done",
      completion_plan: formatFiPlan(true, date),
      completed_at: fiCompletedAt(date),
      execution_status: "auto_completed"
    };
  }
  return null;
};

export const fiExecutionChanges = (item: FiScheduleItem, body: Record<string, unknown>, today: string) => {
  const status = body.execution_status;
  if (!["completed", "in_progress", "paused"].includes(String(status)))
    return invalidFi("Trạng thái thực hiện không hợp lệ.");
  let day = body.completion_date || null;
  if (!day && status === "completed") day = today;
  if (
    day !== null &&
    (typeof day !== "string" ||
      !/^20\d\d-\d\d-\d\d$/.test(day) ||
      isoDate(+day.slice(0, 4), +day.slice(5, 7), +day.slice(8)) !== day)
  )
    return invalidFi("Ngày cập nhật không hợp lệ.");
  const publicItem = ["approved", "completed"].includes(item.status);
  if (status === "paused" && !publicItem) return invalidFi("Chỉ có thể tạm dừng sáng kiến đã được đồng ý.");
  if (status === "paused" && day && day < today) return invalidFi("Ngày dự kiến không được trước hôm nay.");
  if (status === "in_progress" && (!day || day <= today)) return invalidFi("Chọn ngày dự kiến sau hôm nay.");
  if (status === "completed" && day && day > today)
    return invalidFi("Ngày hoàn thành không được sau hôm nay.");
  const plan =
    status === "paused"
      ? day
        ? "Tạm dừng · Dự kiến " + dayLabel(day)
        : "Tạm dừng / Chờ điều kiện triển khai"
      : formatFiPlan(status === "completed", day as string);
  return {
    execution_status: publicItem ? status : null,
    completion_plan: plan,
    completed_at: status === "completed" ? fiCompletedAt(day as string) : null
  };
};
