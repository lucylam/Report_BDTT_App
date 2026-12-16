/**
 * Chuông thông báo trong Chế độ Test: lưu localStorage, theo mã nhân viên của vai đang thử.
 * Đổi vai trên thanh Test sẽ thấy thông báo của người đó (vd. Đội trưởng gửi → đổi sang Quản đốc thấy chuông).
 */
import type { XuongNotice, RoleTarget } from "@/lib/xuong/notify";
import { getXuongToday } from "@/lib/xuong/permissions";
import { ALL_TEST_PERSONAS } from "@/lib/xuong/testPersonas";

export const TEST_NOTIFY_KEY = "xuong_test_notify_v1";

interface TestNotification {
  readonly id: string;
  readonly recipientId: string;
  readonly eventType: string;
  readonly href: string;
  readonly title: string;
  readonly message: string;
  readonly createdAt: string;
  readAt: string | null;
}

const load = (): TestNotification[] => {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TEST_NOTIFY_KEY);
    return raw ? (JSON.parse(raw) as TestNotification[]) : [];
  } catch {
    return [];
  }
};

const save = (items: readonly TestNotification[]): void => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TEST_NOTIFY_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // hết chỗ: bỏ qua
  }
};

export const resetTestNotifications = (): void => {
  if (typeof window !== "undefined") window.localStorage.removeItem(TEST_NOTIFY_KEY);
};

/** Mã nhân viên (trong 55 người thử) đang giữ một trong các vai trò. */
export const testRoleHolders = (targets: readonly RoleTarget[], today = getXuongToday()): string[] =>
  ALL_TEST_PERSONAS.filter((p) =>
    p.actor.roles.some(
      (r) =>
        r.validFrom <= today &&
        (!r.validTo || r.validTo >= today) &&
        targets.some((t) => t.role === r.role && (!t.scopeUnitId || t.scopeUnitId === r.scopeUnitId))
    )
  ).map((p) => p.actor.employeeId);

export const pushTestNotification = (input: {
  readonly employeeIds?: readonly (string | null | undefined)[];
  readonly roles?: readonly RoleTarget[];
  readonly excludeId?: string | null;
  readonly notice: XuongNotice;
}): void => {
  const ids = [...new Set([...(input.employeeIds ?? []), ...(input.roles ? testRoleHolders(input.roles) : [])])].filter(
    (id): id is string => Boolean(id) && id !== input.excludeId
  );
  if (!ids.length) return;
  const now = new Date().toISOString();
  const fresh: TestNotification[] = ids.map((recipientId, i) => ({
    id: `test-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`,
    recipientId,
    eventType: input.notice.eventType,
    href: input.notice.href,
    title: input.notice.title,
    message: input.notice.message,
    createdAt: now,
    readAt: null
  }));
  save([...fresh, ...load()]);
};

/** Dạng giống GET /api/notifications. */
export const listTestNotifications = (employeeId: string) =>
  load()
    .filter((n) => n.recipientId === employeeId)
    .map((n) => ({
      id: n.id,
      module: "xuong",
      eventType: n.eventType,
      href: n.href,
      title: n.title,
      message: n.message,
      readAt: n.readAt ?? undefined,
      createdAt: n.createdAt
    }));

export const markTestNotificationsRead = (employeeId: string, ids: readonly string[] | "all"): void => {
  const now = new Date().toISOString();
  save(
    load().map((n) =>
      n.recipientId === employeeId && !n.readAt && (ids === "all" || ids.includes(n.id)) ? { ...n, readAt: now } : n
    )
  );
};
