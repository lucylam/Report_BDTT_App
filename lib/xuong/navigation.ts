import type { IconName } from "@/components/ui";
import { activeDelegationsOf, delegationUnitsFor } from "@/lib/xuong/delegation";
import { hasXuongRole } from "@/lib/xuong/permissions";
import type { XuongActor } from "@/lib/xuong/types";

export interface XuongNavItem {
  readonly key: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: IconName;
  /** null = chưa có (bôi xám, nhãn "Chưa có"). */
  readonly href: string | null;
  /** true = hiển thị làm mờ, chưa cho bấm vào trên UI điều hướng. */
  readonly disabled?: boolean;
  /** Giai đoạn dự kiến (docs/00 mục 3), hiện trong tooltip mục chưa có. */
  readonly phase?: string;
}

/** Công tác của cổng chung (app_modules) mà người dùng được cấp: BDTT, AM... */
export interface XuongPortalLink {
  readonly key: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: IconName;
  readonly href: string;
}

/** Lối về bảng điều hành chung cũ (trang "/" không tự chuyển sang /xuong khi có ?cong=chung). */
export const PORTAL_HOME_HREF = "/?cong=chung";

export const isXuongToolModule = (module: Pick<XuongPortalLink, "key" | "href">): boolean =>
  module.key === "fi"
    ? module.href === "/xuong/fi"
    : Boolean(module.href) && module.key !== "xuong" && !isXuongRoute(module.href);

/** Chuẩn hóa tên đơn vị hiển thị ở thẻ tài khoản (nvx / Nhân viên Xưởng -> Xưởng Điều khiển). */
export const formatXuongUnitLabel = (
  unitId: string | null | undefined,
  unitName: string | null | undefined
): string => (!unitName || unitId === "nvx" || unitName === "Nhân viên Xưởng" ? "Xưởng Điều khiển" : unitName);

/** Nhãn hiển thị trong menu Xưởng cho từng công tác của cổng chung. */
const PORTAL_LABELS: Readonly<Record<string, string>> = {
  bdtt: "Bảo dưỡng tổng thể (BDTT)",
  am: "Công tác AM"
};

export interface XuongNavGroup {
  readonly label: string;
  readonly items: readonly XuongNavItem[];
}

/**
 * Menu theo mockup (docs/09 mục 1): Chung · Công việc · Nhiệm vụ lớn · Nhân sự · Quản trị.
 * Chỉ các mục đã làm có href; mục khác hiện "Chưa có".
 */
export const getXuongNavigation = (
  actor: XuongActor | null,
  portalModules: readonly XuongPortalLink[] = []
): readonly XuongNavGroup[] => {
  // Mở các công tác thuộc Xưởng (BDTT, AM...) ngay dưới nhóm Nhiệm vụ Xưởng trên sidebar.
  const moduleItems: XuongNavItem[] = portalModules
    .filter(isXuongToolModule)
    .map((module) => ({
      key: `module-${module.key}`,
      label: PORTAL_LABELS[module.key] ?? module.label,
      shortLabel: module.shortLabel,
      icon: module.icon,
      href: module.href,
      disabled: module.key === "bdtt" || module.key === "am"
    }));
  const groups: XuongNavGroup[] = [
    {
      label: "Chung",
      items: [
        { key: "home", label: "Tổng quan", shortLabel: "Tổng quan", icon: "dashboard", href: "/xuong" },
        { key: "mywork", label: "Việc của tôi", shortLabel: "Việc của tôi", icon: "check", href: null, disabled: true, phase: "Giai đoạn 2" }
      ]
    },
    {
      label: "Công việc",
      items: [
        { key: "weekly", label: "Báo cáo tuần", shortLabel: "Báo cáo tuần", icon: "chart", href: "/xuong/bao-cao-tuan" },
        { key: "wo", label: "BDĐK & Sửa chữa đột xuất", shortLabel: "BDĐK", icon: "workorder", href: null, phase: "Giai đoạn 2" }
      ]
    },
    {
      label: "Nhiệm vụ Xưởng",
      items: [
        ...moduleItems,
        { key: "khmt", label: "Kế hoạch mục tiêu (KHMT)", shortLabel: "KHMT", icon: "data", href: null, phase: "Giai đoạn 4" }
      ]
    },
    {
      label: "Nhân sự",
      items: [
        { key: "people", label: "Danh sách nhân sự", shortLabel: "Nhân sự", icon: "people", href: "/xuong/nhan-su" },
        { key: "leave", label: "Kế hoạch làm việc", shortLabel: "Kế hoạch làm việc", icon: "calendar", href: "/xuong/nghi-phep" },
        // Ủy quyền: Đội/Tổ trưởng chính thức, QĐ, admin; và người đang nhận ủy quyền (xem của mình).
        ...(delegationUnitsFor(actor).length > 0 || activeDelegationsOf(actor).length > 0
          ? [{ key: "delegate", label: "Ủy quyền", shortLabel: "Ủy quyền", icon: "account" as const, href: "/xuong/uy-quyen" }]
          : [])
      ]
    }
  ];

  // Vai trò & tài khoản, Nhật ký thay đổi: chỉ hiện cho Quản trị viên (vai trò admin), anh Vinh chốt 16/12/2026.
  const isAdmin = hasXuongRole(actor, "admin");
  const canAccessRoles = isAdmin;
  const canViewAudit = isAdmin;
  const adminItems: XuongNavItem[] = [
    ...(canAccessRoles
      ? [{ key: "access", label: "Vai trò & tài khoản", shortLabel: "Vai trò", icon: "shield" as const, href: "/xuong/quan-tri/vai-tro" }]
      : []),
    ...(canViewAudit
      ? [{ key: "audit", label: "Nhật ký thay đổi", shortLabel: "Nhật ký", icon: "history" as const, href: "/xuong/quan-tri/nhat-ky" }]
      : [])
  ];
  if (adminItems.length > 0) {
    groups.push({
      label: "Quản trị",
      items: adminItems
    });
  }
  return groups;
};

export const countUnavailable = (groups: readonly XuongNavGroup[]): number =>
  groups.reduce((sum, group) => sum + group.items.filter((item) => !item.href).length, 0);

const isRouteUnder = (pathname: string, root: string): boolean =>
  pathname === root || pathname.startsWith(`${root}/`);

export const isXuongRoute = (pathname: string): boolean => isRouteUnder(pathname, "/xuong");

const isBdttRoute = (pathname: string): boolean =>
  isRouteUnder(pathname, "/admin") ||
  isRouteUnder(pathname, "/worker") ||
  pathname === "/task-info" ||
  isRouteUnder(pathname, "/xuong/bdtt");

const isAmRoute = (pathname: string): boolean =>
  isRouteUnder(pathname, "/am") || isRouteUnder(pathname, "/xuong/am");

export const isXuongWorkspaceRoute = (pathname: string): boolean =>
  isXuongRoute(pathname) || isBdttRoute(pathname) || isAmRoute(pathname);

/**
 * Mục BDTT đại diện cả Giám sát và Công việc; mục AM đại diện Công tác AM.
 * Mục có ?query khớp được ưu tiên hơn mục cùng đường dẫn không có query.
 */
export const getActiveNavKey = (
  groups: readonly XuongNavGroup[],
  pathname: string,
  search: string
): string | null => {
  const params = new URLSearchParams(search);
  let best: { key: string; score: number } | null = null;
  for (const item of groups.flatMap((group) => group.items)) {
    if (!item.href) continue;
    if (item.key === "module-bdtt" && isBdttRoute(pathname)) return item.key;
    if (item.key === "module-am" && isAmRoute(pathname)) return item.key;
    const [path, query = ""] = item.href.split("?");
    const pathMatch = path === "/xuong" ? pathname === "/xuong" : isRouteUnder(pathname, path);
    if (!pathMatch) continue;
    const wanted = new URLSearchParams(query);
    let queryMatch = true;
    wanted.forEach((value, name) => {
      if (params.get(name) !== value) queryMatch = false;
    });
    if (!queryMatch) continue;
    const score = path.length * 10 + [...wanted.keys()].length;
    if (!best || score > best.score) best = { key: item.key, score };
  }
  return best?.key ?? null;
};

/**
 * Trang "/" chuyển sang Cổng Xưởng khi người dùng được cấp công tác "xuong"
 * (chỉ 55 người Xưởng), trừ khi mở bằng ?cong=chung (lối về bảng điều hành chung).
 */
export const getXuongPortalRedirect = (
  modules: readonly { readonly key: string; readonly href: string }[],
  search: string
): string | null => {
  if (new URLSearchParams(search).get("cong") === "chung") return null;
  const xuong = modules.find((module) => module.key === "xuong");
  return xuong?.href?.startsWith("/xuong") ? xuong.href : null;
};
