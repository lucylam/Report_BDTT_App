"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Button } from "@/components/ui";
import { getTestPersona, TEST_PERSONAS } from "@/lib/xuong/testPersonas";
import { handleTestApiRequest, resetTestDb, TEST_MODE_KEY, TEST_ROLE_KEY } from "@/lib/xuong/testStore";

let fetchPatched = false;
let nativeFetch: typeof window.fetch | null = null;

/** Chế độ Test chỉ bật ở môi trường dev hoặc khi đặt biến NEXT_PUBLIC_XUONG_TEST_MODE=1. */
export const isTestFeatureEnabled = (): boolean =>
  process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_XUONG_TEST_MODE === "1";

export const isTestModeActive = (): boolean =>
  isTestFeatureEnabled() && typeof window !== "undefined" && window.localStorage.getItem(TEST_MODE_KEY) === "1";

export const getActiveTestPersonaId = (): string =>
  (typeof window !== "undefined" ? window.localStorage.getItem(TEST_ROLE_KEY) : null) || "dt_tbdl";

/** Cài bộ chặn fetch trên trình duyệt cho /api/xuong/* khi Chế độ Test được phép bật. */
export const ensureTestFetchInterceptor = (): void => {
  if (!isTestFeatureEnabled() || typeof window === "undefined" || fetchPatched) return;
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

export const switchTestPersona = (personaId: string): void => {
  if (!isTestFeatureEnabled() || typeof window === "undefined") return;
  window.localStorage.setItem(TEST_MODE_KEY, "1");
  window.localStorage.setItem(TEST_ROLE_KEY, personaId);
  ensureTestFetchInterceptor();
  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.delete("donVi");
  window.location.assign(nextUrl.toString());
};

export const exitTestMode = (): void => {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TEST_MODE_KEY);
  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.delete("donVi");
  window.location.assign(nextUrl.toString());
};

/** Thanh chuyển vai nhanh ở đầu trang — chỉ hiện khi Chế độ Test đang BẬT. */
export const XuongTestBar = (): React.ReactElement | null => {
  const [active, setActive] = useState(false);
  const [personaId, setPersonaId] = useState("dt_tbdl");

  useEffect(() => {
    if (!isTestFeatureEnabled()) return;
    ensureTestFetchInterceptor();
    const id = window.setTimeout(() => {
      setActive(isTestModeActive());
      setPersonaId(getActiveTestPersonaId());
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  if (!isTestFeatureEnabled() || !active) return null;
  const persona = getTestPersona(personaId);

  return (
    <div className="border-b border-amber-500/30 bg-amber-50/85 px-2.5 py-1.5 text-amber-950 backdrop-blur-md dark:border-amber-400/20 dark:bg-amber-950/70 dark:text-amber-100 sm:px-3 print:hidden">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 sm:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <Badge className="v10-nowrap shrink-0" tone="warning">TEST</Badge>
          <select
            aria-label="Đóng vai kiểm thử"
            className="focus-ring min-h-8 min-w-0 flex-1 rounded-lg border border-amber-600/30 bg-white/85 px-2 text-[12px] font-semibold text-amber-950 dark:border-amber-400/25 dark:bg-amber-900/50 dark:text-amber-100"
            onChange={(e) => switchTestPersona(e.target.value)}
            value={persona.id}
          >
            {TEST_PERSONAS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.shortLabel} · {p.actor.fullName}
              </option>
            ))}
          </select>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            className="focus-ring v10-nowrap min-h-8 rounded-lg border border-amber-600/30 bg-white/85 px-2 text-[11.5px] font-semibold text-amber-950 dark:border-amber-400/25 dark:bg-amber-900/40 dark:text-amber-100"
            onClick={() => {
              resetTestDb();
              window.location.reload();
            }}
            type="button"
          >
            Đặt lại
          </button>
          <button
            className="focus-ring v10-nowrap min-h-8 rounded-lg bg-rose-600 px-2 text-[11.5px] font-semibold text-white"
            onClick={exitTestMode}
            type="button"
          >
            Thoát
          </button>
        </div>
      </div>

      <div className="mx-auto hidden max-w-[1600px] flex-wrap items-center justify-between gap-2 sm:flex">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="warning">TEST · Lưu cục bộ</Badge>
          <span className="text-[12.5px] font-semibold">Đang đóng vai: {persona.actor.fullName}</span>
          <div aria-label="Chuyển nhanh vai trò test" className="flex flex-wrap gap-1" role="group">
            {TEST_PERSONAS.map((p) => (
              <button
                className={`focus-ring v10-nowrap min-h-7 shrink-0 rounded-full border px-2.5 text-[12px] font-semibold transition-colors ${
                  p.id === persona.id
                    ? "border-amber-700 bg-amber-700 text-white"
                    : "border-amber-600/30 bg-white/75 text-amber-950 hover:bg-amber-100 dark:border-amber-400/25 dark:bg-amber-900/40 dark:text-amber-100 dark:hover:bg-amber-900/70"
                }`}
                key={p.id}
                onClick={() => switchTestPersona(p.id)}
                title={p.summary}
                type="button"
              >
                {p.shortLabel}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            className="focus-ring inline-flex min-h-8 items-center rounded-xl border border-amber-600/30 bg-white/75 px-3 text-[12.5px] font-semibold text-amber-950 no-underline hover:bg-amber-100 dark:border-amber-400/25 dark:bg-amber-900/40 dark:text-amber-100"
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
            Thoát Test
          </Button>
        </div>
      </div>
    </div>
  );
};
