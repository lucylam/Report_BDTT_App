import type { IconName } from "@/components/ui";
import { canXuong, hasXuongRole, isXuongViewer } from "@/lib/xuong/permissions";
import type { XuongActor } from "@/lib/xuong/types";

export interface XuongNavItem {
  readonly key: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: IconName;
  /** null = chưa có (bôi xám, nhãn "Chưa có"). */
  readonly href: string | null;
  /** Giai đoạn dự kiến (docs/00 mục 3), hiện trong tooltip mục chưa có. */
  readonly phase?: string;
}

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
  bdttHref: string
): readonly XuongNavGroup[] => {
  const groups: XuongNavGroup[] = [
    {
      label: "Chung",
      items: [
        { key: "home", label: "Tổng quan", shortLabel: "Tổng quan", icon: "dashboard", href: "/xuong" },
        { key: "mywork", label: "Việc của tôi", shortLabel: "Việc", icon: "check", href: null, phase: "Giai đoạn 2" }
      ]
    },
    {
      label: "Công việc",
      items: [
        { key: "weekly", label: "Báo cáo tuần", shortLabel: "Báo cáo", icon: "chart", href: null, phase: "Giai đoạn 1T" },
        { key: "wo", label: "BDĐK & Sửa chữa đột xuất", shortLabel: "BDĐK", icon: "workorder", href: null, phase: "Giai đoạn 2" }
      ]
    },
    {
      label: "Nhiệm vụ lớn",
      items: [
        { key: "khmt", label: "Kế hoạch mục tiêu (KHMT)", shortLabel: "KHMT", icon: "data", href: null, phase: "Giai đoạn 4" },
        { key: "bdtt", label: "Bảo dưỡng tổng thể (BDTT)", shortLabel: "BDTT", icon: "settings", href: bdttHref }
      ]
    },
    {
      label: "Nhân sự",
      items: [
        { key: "people", label: "Danh sách nhân sự", shortLabel: "Nhân sự", icon: "people", href: "/xuong/nhan-su" },
        { key: "leave", label: "Kế hoạch nghỉ phép", shortLabel: "Nghỉ phép", icon: "calendar", href: null, phase: "Giai đoạn 1" }
      ]
    }
  ];

  const canSeeAdmin =
    hasXuongRole(actor, "admin") || isXuongViewer(actor) || canXuong(actor, "audit.view");
  if (canSeeAdmin) {
    groups.push({
      label: "Quản trị",
      items: [
        { key: "access", label: "Vai trò & phạm vi", shortLabel: "Vai trò", icon: "shield", href: "/xuong/nhan-su?xem=vai-tro" },
        { key: "audit", label: "Nhật ký thay đổi", shortLabel: "Nhật ký", icon: "history", href: null, phase: "Giai đoạn 1" }
      ]
    });
  }
  return groups;
};

export const countUnavailable = (groups: readonly XuongNavGroup[]): number =>
  groups.reduce((sum, group) => sum + group.items.filter((item) => !item.href).length, 0);

/**
 * Mục đang mở: chỉ xét link trong /xuong (link BDTT không bao giờ "đang mở").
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
    if (!item.href || !item.href.startsWith("/xuong")) continue;
    const [path, query = ""] = item.href.split("?");
    const pathMatch = path === "/xuong" ? pathname === "/xuong" : pathname === path || pathname.startsWith(`${path}/`);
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
