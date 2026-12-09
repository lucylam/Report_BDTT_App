"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, Dialog, Textarea } from "@/components/ui";
import type { LeavePlanStatus } from "@/lib/xuong/leave/types";
import { LEAVE_STATUS_LABELS } from "@/lib/xuong/leave/workflow";

export const fetchJson = async <T,>(
  url: string,
  init?: RequestInit
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> => {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      ...init,
      headers: init?.body ? { "Content-Type": "application/json", ...(init.headers ?? {}) } : init?.headers
    });
    const payload = (await response.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null;
    if (!response.ok || !payload || payload.ok === false) {
      return { ok: false, status: response.status, error: payload?.error || "Không kết nối được máy chủ." };
    }
    return { ok: true, data: payload };
  } catch {
    return { ok: false, status: 0, error: "Mất kết nối máy chủ. Thử lại sau." };
  }
};

const STATUS_TONE: Readonly<Record<LeavePlanStatus, "neutral" | "info" | "success" | "danger">> = {
  draft: "neutral",
  pending: "info",
  approved: "success",
  returned: "danger"
};

const STATUS_ICON: Readonly<Record<LeavePlanStatus, string>> = {
  draft: "✎",
  pending: "⏳",
  approved: "✓",
  returned: "↩"
};

/** Trạng thái luôn kèm biểu tượng + chữ (không chỉ màu, docs/09 mục 2). */
export const PlanStatusBadge = ({ status }: { readonly status: LeavePlanStatus | null }): React.ReactElement =>
  status ? (
    <Badge tone={STATUS_TONE[status]}>
      <span aria-hidden="true" className="mr-1">
        {STATUS_ICON[status]}
      </span>
      {LEAVE_STATUS_LABELS[status]}
    </Badge>
  ) : (
    <Badge tone="neutral">Chưa có bảng</Badge>
  );

export const useToast = (): { readonly message: string | null; readonly show: (text: string) => void } => {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const show = useCallback((text: string) => {
    setMessage(text);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(null), 2800);
  }, []);
  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);
  return { message, show };
};

export const Toast = ({ message }: { readonly message: string | null }): React.ReactElement => (
  <div
    aria-live="polite"
    className={`pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[#1f2937] px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-opacity ${
      message ? "opacity-100" : "opacity-0"
    }`}
    role="status"
  >
    {message ?? ""}
  </div>
);

export interface PromptRequest {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly needText: boolean;
  readonly placeholder?: string;
  readonly danger?: boolean;
  readonly onConfirm: (text: string) => void;
}

/** Hộp xác nhận (có thể bắt nhập lý do). */
export const PromptDialog = ({
  request,
  onClose
}: {
  readonly request: PromptRequest | null;
  readonly onClose: () => void;
}): React.ReactElement | null => {
  const [text, setText] = useState("");
  if (!request) return null;
  const disabled = request.needText && !text.trim();
  return (
    <Dialog description={request.description} onClose={onClose} title={request.title}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (disabled) return;
          request.onConfirm(text.trim());
          setText("");
          onClose();
        }}
      >
        {request.needText ? (
          <Textarea
            aria-label={request.placeholder ?? "Lý do"}
            className="min-h-24"
            onChange={(event) => setText(event.target.value)}
            placeholder={request.placeholder ?? "Lý do"}
            value={text}
          />
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose} variant="secondary">
            Hủy
          </Button>
          <Button disabled={disabled} type="submit" variant={request.danger ? "danger" : "primary"}>
            {request.confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};

export const normalizeSearch = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
