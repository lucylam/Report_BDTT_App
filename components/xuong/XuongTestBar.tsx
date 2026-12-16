"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Button } from "@/components/ui";
import { formatTestPersonaOption, getTestPersona, TEST_PERSONA_GROUPS } from "@/lib/xuong/testPersonas";
import {
  handleTestApiRequest,
  resetTestDb,
  TEST_ACCOUNT_KEY,
  TEST_MODE_KEY,
  TEST_ROLE_KEY
} from "@/lib/xuong/testStore";

let fetchPatched = false;
let nativeFetch: typeof window.fetch | null = null;

/** Chế độ Test chỉ bật ở môi trường dev hoặc khi đặt biến NEXT_PUBLIC_XUONG_TEST_MODE=1. */
export const isTestFeatureEnabled = (): boolean =>
  process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_XUONG_TEST_MODE === "1";

/**
 * Kiểm tra phiên hiện tại được mở bằng tài khoản test/test (lưu cục bộ 100%).
 * Chỉ có hiệu lực khi Chế độ Test được bật (dev hoặc NEXT_PUBLIC_XUONG_TEST_MODE=1):
 * trên production không bật cờ, khóa localStorage còn sót cũng không mở được Chế độ Test.
 */
export const isTestAccountSession = (): boolean =>
  isTestFeatureEnabled() &&
  typeof window !== "undefined" &&
  window.localStorage.getItem(TEST_ACCOUNT_KEY) === "1";

/** Runtime cho phép dùng Chế độ Test: bật cờ hệ thống (tài khoản test/test cũng chỉ chạy khi có cờ). */
export const canUseTestRuntime = (): boolean => isTestFeatureEnabled() || isTestAccountSession();

export const isTestModeActive = (): boolean =>
  typeof window !== "undefined" &&
  (isTestAccountSession() || (isTestFeatureEnabled() && window.localStorage.getItem(TEST_MODE_KEY) === "1"));

export const getActiveTestPersonaId = (): string =>
  (typeof window !== "undefined" ? window.localStorage.getItem(TEST_ROLE_KEY) : null) || "dt_tbdl";

export const clearTestSessionKeys = (): void => {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TEST_ACCOUNT_KEY);
  window.localStorage.removeItem(TEST_MODE_KEY);
};

/** Hook kiểm tra khả năng dùng Chế độ Test an toàn với SSR hydration. */
export const useTestRuntimeAvailable = (): boolean => {
  const [available, setAvailable] = useState<boolean>(() => isTestFeatureEnabled());
  useEffect(() => {
    const id = window.setTimeout(() => {
      setAvailable(canUseTestRuntime());
    }, 0);
    return () => window.clearTimeout(id);
  }, []);
  return available;
};

/** Cài bộ chặn fetch trên trình duyệt cho /api/xuong/* (và các API phụ của tài khoản test) khi Chế độ Test được phép bật. */
export const ensureTestFetchInterceptor = (): void => {
  if (!canUseTestRuntime() || typeof window === "undefined" || fetchPatched) return;
  nativeFetch = window.fetch.bind(window);
  fetchPatched = true;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (isTestModeActive()) {
      const urlStr = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const handled = await handleTestApiRequest(urlStr, init, nativeFetch!);
      if (handled) return handled;
    }
    return nativeFetch!(input, init);
  };
};

/** Đăng nhập bằng tài khoản test/test -> mặc định vào Cổng Xưởng ở Chế độ Test (localStorage). */
export const enterTestAccountSession = (defaultPersonaId = "tong_hop"): void => {
  if (typeof window === "undefined" || !isTestFeatureEnabled()) return;
  window.localStorage.setItem(TEST_ACCOUNT_KEY, "1");
  window.localStorage.setItem(TEST_MODE_KEY, "1");
  if (!window.localStorage.getItem(TEST_ROLE_KEY)) {
    window.localStorage.setItem(TEST_ROLE_KEY, defaultPersonaId);
  }
  ensureTestFetchInterceptor();
  window.location.assign("/xuong");
};

export const switchTestPersona = (personaId: string): void => {
  if (!canUseTestRuntime() || typeof window === "undefined") return;
  window.localStorage.setItem(TEST_MODE_KEY, "1");
  window.localStorage.setItem(TEST_ROLE_KEY, personaId);
  ensureTestFetchInterceptor();
  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.delete("donVi");
  window.location.assign(nextUrl.toString());
};

export const exitTestMode = (): void => {
  if (typeof window === "undefined") return;
  if (isTestAccountSession()) {
    clearTestSessionKeys();
    window.location.assign("/");
    return;
  }
  window.localStorage.removeItem(TEST_MODE_KEY);
  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.delete("donVi");
  window.location.assign(nextUrl.toString());
};

const PersonaOptGroups = (): React.ReactElement => (
  <>
    {TEST_PERSONA_GROUPS.map((group) => (
      <optgroup key={group.unitId} label={group.unitLabel}>
        {group.personas.map((p) => (
          <option key={p.id} value={p.id}>
            {formatTestPersonaOption(p)}
          </option>
        ))}
      </optgroup>
    ))}
  </>
);

/** Thanh chuyển vai nhanh ở đầu trang — chỉ hiện khi Chế độ Test đang BẬT. */
export const XuongTestBar = (): React.ReactElement | null => {
  const [active, setActive] = useState(false);
  const [personaId, setPersonaId] = useState("dt_tbdl");
  const [testAccount, setTestAccount] = useState(false);

  useEffect(() => {
    if (!canUseTestRuntime()) return;
    ensureTestFetchInterceptor();
    const id = window.setTimeout(() => {
      setActive(isTestModeActive());
      setPersonaId(getActiveTestPersonaId());
      setTestAccount(isTestAccountSession());
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  if (!active) return null;
  const persona = getTestPersona(personaId);

  return (
    <div className="border-b border-amber-500/30 bg-amber-50/85 px-2.5 py-1.5 text-amber-950 backdrop-blur-md dark:border-amber-400/20 dark:bg-amber-950/70 dark:text-amber-100 sm:px-3 print:hidden">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 sm:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <Badge className="v10-nowrap shrink-0" tone="warning">TEST</Badge>
          <select
            aria-label="Chọn nhân sự đóng vai kiểm thử"
            className="focus-ring min-h-8 min-w-0 flex-1 rounded-lg border border-amber-600/30 bg-white/85 px-2 text-[0.75rem] font-semibold text-amber-950 dark:border-amber-400/25 dark:bg-amber-900/50 dark:text-amber-100"
            onChange={(e) => switchTestPersona(e.target.value)}
            value={persona.id}
          >
            <PersonaOptGroups />
          </select>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            className="focus-ring v10-nowrap min-h-8 rounded-lg border border-amber-600/30 bg-white/85 px-2 text-[0.7188rem] font-semibold text-amber-950 dark:border-amber-400/25 dark:bg-amber-900/40 dark:text-amber-100"
            onClick={() => {
              resetTestDb();
              window.location.reload();
            }}
            type="button"
          >
            Đặt lại
          </button>
          <button
            className="focus-ring v10-nowrap min-h-8 rounded-lg bg-rose-600 px-2 text-[0.7188rem] font-semibold text-white"
            onClick={exitTestMode}
            type="button"
          >
            Thoát
          </button>
        </div>
      </div>

      <div className="mx-auto hidden max-w-[1600px] flex-wrap items-center justify-between gap-2 sm:flex">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <Badge className="v10-nowrap shrink-0" tone="warning">
            {testAccount ? "Tài khoản TEST · Lưu cục bộ" : "TEST · Lưu cục bộ"}
          </Badge>
          <label className="text-[0.7812rem] font-semibold" htmlFor="xuong-test-persona-select">
            Đóng vai (55 CBCNV):
          </label>
          <select
            aria-label="Chọn bất kỳ CBCNV nào để đóng vai kiểm thử"
            className="focus-ring min-h-8 min-w-[260px] max-w-[380px] flex-1 rounded-xl border border-amber-600/30 bg-white/85 px-2.5 text-[0.7812rem] font-semibold text-amber-950 dark:border-amber-400/25 dark:bg-amber-900/50 dark:text-amber-100"
            id="xuong-test-persona-select"
            onChange={(e) => switchTestPersona(e.target.value)}
            value={persona.id}
          >
            <PersonaOptGroups />
          </select>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <Link
            className="focus-ring inline-flex min-h-8 items-center rounded-xl border border-amber-600/30 bg-white/75 px-3 text-[0.7812rem] font-semibold text-amber-950 no-underline hover:bg-amber-100 dark:border-amber-400/25 dark:bg-amber-900/40 dark:text-amber-100"
            href="/xuong/test"
          >
            Bảng Test
          </Link>
          <Button
            onClick={() => {
              resetTestDb();
              window.location.reload();
            }}
            size="sm"
            variant="secondary"
          >
            Đặt lại dữ liệu mẫu
          </Button>
          <Button onClick={exitTestMode} size="sm" variant="danger">
            {testAccount ? "Đăng xuất Test" : "Thoát Test"}
          </Button>
        </div>
      </div>
    </div>
  );
};
