"use client";

import { useCallback, useEffect, useState } from "react";
import { XUONG_ROLE_LABELS } from "@/lib/xuong/permissions";
import type { XuongRole } from "@/lib/xuong/types";

export interface XuongMe {
  readonly actor: {
    readonly employeeId: string;
    readonly fullName: string;
    readonly title: string;
    readonly unitId: string | null;
    readonly unitName: string | null;
    readonly roles: readonly {
      readonly role: XuongRole;
      readonly label: string;
      readonly scopeUnitId: string | null;
      readonly validTo: string | null;
      /** Kíp phụ trách (Tổ trưởng kíp). */
      readonly scopeCrew?: number | null;
      /** Có = vai trò do ủy quyền (người ủy quyền). */
      readonly delegatedBy?: string | null;
      readonly delegatedByName?: string | null;
    }[];
  };
  readonly scopeLabel: string;
  readonly access: {
    readonly viewAllUnits: boolean;
    readonly configAdmin: boolean;
    readonly auditView: boolean;
  };
}

type XuongMeState =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly me: XuongMe }
  | { readonly status: "unauthorized" }
  | { readonly status: "forbidden" | "error"; readonly message: string };

export const useXuongMe = (enabled = true): XuongMeState & { readonly reload: () => void } => {
  const [state, setState] = useState<XuongMeState>({ status: "loading" });

  const load = useCallback(async (): Promise<void> => {
    try {
      const response = await fetch("/api/xuong/me", { cache: "no-store" });
      const payload = (await response.json().catch(() => null)) as
        | (XuongMe & { readonly ok?: boolean; readonly error?: string })
        | null;
      if (response.status === 401) {
        setState({ status: "unauthorized" });
        return;
      }
      if (!response.ok || !payload?.ok) {
        setState({
          status: response.status === 403 ? "forbidden" : "error",
          message: payload?.error || "Không tải được thông tin người dùng."
        });
        return;
      }
      setState({
        status: "ready",
        me: {
          ...payload,
          scopeLabel: payload.scopeLabel?.trim() ?? "",
          actor: {
            ...payload.actor,
            roles: payload.actor.roles.map((item) => ({
              ...item,
              label: (item.label === item.role ? "" : item.label?.trim()) || XUONG_ROLE_LABELS[item.role] || "Vai trò khác"
            }))
          }
        }
      });
    } catch {
      setState({ status: "error", message: "Mất kết nối máy chủ. Thử lại sau." });
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const timerId = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timerId);
  }, [enabled, load]);

  return { ...state, reload: () => void load() };
};
