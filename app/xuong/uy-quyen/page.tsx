"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Alert, Badge, Button, EmptyState, Field, Input, SectionSkeleton, Select, Widget, WidgetHeader } from "@/components/ui";
import { XuongShell } from "@/components/xuong/XuongShell";
import { useXuongWorkspace } from "@/components/xuong/XuongWorkspace";
import type { DelegationResponse, DelegationRowView, DelegationUnitView } from "@/lib/xuong/delegation";
import { unitHeadTitle } from "@/lib/xuong/permissions";

type LoadState =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly view: DelegationResponse }
  | { readonly status: "error"; readonly message: string };

const fmt = (iso: string | null): string => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—");

const addDays = (iso: string, days: number): string =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const STATE_BADGE: Readonly<Record<DelegationRowView["state"], { readonly label: string; readonly tone: "success" | "primary" | "neutral" }>> = {
  active: { label: "Đang hiệu lực", tone: "success" },
  upcoming: { label: "Sắp bắt đầu", tone: "primary" },
  ended: { label: "Đã hết hạn", tone: "neutral" }
};

const callApi = async (method: "POST" | "DELETE", body: unknown): Promise<DelegationResponse> => {
  const response = await fetch("/api/xuong/uy-quyen", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const payload = (await response.json().catch(() => null)) as (DelegationResponse & { error?: string }) | null;
  if (!response.ok || !payload?.ok) throw new Error(payload?.error || "Không lưu được. Thử lại.");
  return payload;
};

const DelegationList = ({
  rows,
  busyId,
  onRevoke
}: {
  readonly rows: readonly DelegationRowView[];
  readonly busyId: string | null;
  readonly onRevoke: (row: DelegationRowView) => void;
}): React.ReactElement => {
  // Xác nhận ngay tại dòng (không dùng hộp thoại trình duyệt): bấm Thu hồi → hiện nút Xác nhận / Không.
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  return (
  <ul className="grid gap-2.5" aria-label="Danh sách ủy quyền">
    {rows.map((row) => {
      const badge = STATE_BADGE[row.state];
      const confirming = confirmingId === row.id;
      return (
        <li className="v10-subcard flex flex-wrap items-center justify-between gap-3 p-3.5" key={row.id}>
          <div className="min-w-0">
            <p className="text-[0.9375rem] font-semibold text-[var(--foreground)]">
              {row.employeeName} <Badge tone={badge.tone}>{badge.label}</Badge>
            </p>
            <p className="mt-0.5 text-[0.8125rem] text-[var(--text-muted)]">
              {fmt(row.validFrom)} – {fmt(row.validTo)} · do {row.delegatedByName} ủy quyền
              {row.note ? ` · ${row.note}` : ""}
            </p>
          </div>
          {row.canRevoke && !confirming ? (
            <Button disabled={busyId === row.id} onClick={() => setConfirmingId(row.id)} size="sm" variant="secondary">
              {row.state === "upcoming" ? "Hủy ủy quyền" : "Thu hồi"}
            </Button>
          ) : null}
          {row.canRevoke && confirming ? (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Xác nhận thu hồi">
              <span className="text-[0.8125rem] text-[var(--text-muted)]">
                {row.state === "upcoming" ? "Hủy lần ủy quyền này?" : "Thu hồi? Người này còn quyền đến hết hôm nay."}
              </span>
              <Button
                disabled={busyId === row.id}
                onClick={() => {
                  setConfirmingId(null);
                  onRevoke(row);
                }}
                size="sm"
                variant="danger"
              >
                Xác nhận
              </Button>
              <Button onClick={() => setConfirmingId(null)} size="sm" variant="ghost">
                Không
              </Button>
            </div>
          ) : null}
        </li>
      );
    })}
  </ul>
  );
};

const UnitCard = ({
  unit,
  today,
  maxDays,
  onChanged
}: {
  readonly unit: DelegationUnitView;
  readonly today: string;
  readonly maxDays: number;
  readonly onChanged: (view: DelegationResponse) => void;
}): React.ReactElement => {
  const [employeeId, setEmployeeId] = useState("");
  const [validFrom, setValidFrom] = useState(today);
  const [validTo, setValidTo] = useState(addDays(today, 6));
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasOpen = unit.delegations.some((row) => row.state !== "ended");

  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const view = await callApi("POST", { unitId: unit.id, employeeId, validFrom, validTo, note });
      onChanged(view);
      setEmployeeId("");
      setNote("");
      toast.success("Đã ủy quyền. Người được ủy quyền nhận thông báo.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const revoke = async (row: DelegationRowView): Promise<void> => {
    setBusyId(row.id);
    try {
      onChanged(await callApi("DELETE", { id: row.id }));
      toast.success("Đã thu hồi ủy quyền.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Widget>
      <WidgetHeader icon="account" subtitle={`Ủy quyền toàn quyền ${unit.headTitle} có thời hạn`} title={unit.name} />
      <div className="flex flex-col gap-4">
        {unit.delegations.length ? (
          <DelegationList busyId={busyId} onRevoke={(row) => void revoke(row)} rows={unit.delegations} />
        ) : (
          <p className="text-[0.875rem] text-[var(--text-muted)]">Chưa có ủy quyền nào.</p>
        )}
        {hasOpen ? (
          <Alert tone="info">Mỗi đơn vị chỉ một người được ủy quyền cùng lúc. Muốn đổi người: thu hồi lần đang có rồi tạo lại.</Alert>
        ) : null}
        <form className="grid gap-3 border-t border-[var(--v10-card-outer-ring)] pt-4 md:grid-cols-2" onSubmit={(e) => void submit(e)}>
          <Field label="Người được ủy quyền">
            <Select onChange={(e) => setEmployeeId(e.target.value)} required value={employeeId}>
              <option value="">Chọn thành viên…</option>
              {unit.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} · {m.id} · {m.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field hint="Ví dụ: đi công tác, nghỉ phép" label="Lý do (không bắt buộc)">
            <Input maxLength={500} onChange={(e) => setNote(e.target.value)} value={note} />
          </Field>
          <Field label="Từ ngày">
            <Input min={today} onChange={(e) => setValidFrom(e.target.value)} required type="date" value={validFrom} />
          </Field>
          <Field hint={`Tối đa ${maxDays} ngày, tính cả ngày đầu và cuối.`} label="Đến hết ngày">
            <Input
              max={validFrom ? addDays(validFrom, maxDays - 1) : undefined}
              min={validFrom || today}
              onChange={(e) => setValidTo(e.target.value)}
              required
              type="date"
              value={validTo}
            />
          </Field>
          {error ? (
            <div className="md:col-span-2">
              <Alert tone="danger">{error}</Alert>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-3 md:col-span-2">
            <Button disabled={saving || !employeeId} type="submit">
              {saving ? "Đang lưu…" : "Ủy quyền"}
            </Button>
            <p className="text-[0.8125rem] text-[var(--text-muted)]">
              Người được ủy quyền có toàn quyền {unit.headTitle}: sửa, nộp báo cáo tuần; sửa, duyệt kế hoạch tháng. Mọi thao tác ghi nhật ký
              “(thay …)”.
            </p>
          </div>
        </form>
      </div>
    </Widget>
  );
};

const XuongDelegationPage = (): React.ReactElement => {
  const { state: me } = useXuongWorkspace();
  const [load, setLoad] = useState<LoadState>({ status: "loading" });

  const fetchView = useCallback(async (): Promise<void> => {
    try {
      const response = await fetch("/api/xuong/uy-quyen", { cache: "no-store" });
      const payload = (await response.json().catch(() => null)) as (DelegationResponse & { error?: string }) | null;
      if (!response.ok || !payload?.ok) {
        setLoad({ status: "error", message: payload?.error || "Không tải được danh sách ủy quyền." });
        return;
      }
      setLoad({ status: "ready", view: payload });
    } catch {
      setLoad({ status: "error", message: "Mất kết nối máy chủ." });
    }
  }, []);

  useEffect(() => {
    if (me.status !== "ready") return;
    const timerId = window.setTimeout(() => void fetchView(), 0);
    return () => window.clearTimeout(timerId);
  }, [fetchView, me.status]);

  const view = load.status === "ready" ? load.view : null;
  const mine = useMemo(() => view?.mine ?? [], [view]);

  return (
    <XuongShell
      description="Đội trưởng, Tổ trưởng TC ủy quyền cho một thành viên trong đơn vị làm thay trong một khoảng ngày. Hết hạn tự hết quyền."
      title="Ủy quyền"
    >
      {() => (
        <div className="flex flex-col gap-4">
          {load.status === "loading" ? <SectionSkeleton label="Đang tải ủy quyền…" rows={4} /> : null}
          {load.status === "error" ? <Alert tone="danger">{load.message}</Alert> : null}
          {mine.length ? (
            <Widget>
              <WidgetHeader icon="shield" title="Bạn đang được ủy quyền" />
              <ul className="grid gap-2.5">
                {mine.map((row) => (
                  <li className="v10-subcard p-3.5 text-[0.9375rem]" key={row.id}>
                    <span className="font-semibold">{unitHeadTitle(row.unitId)}</span> thay {row.delegatedByName} ·{" "}
                    {fmt(row.validFrom)} – {fmt(row.validTo)}
                    {row.state === "upcoming" ? " (sắp bắt đầu)" : ""}
                  </li>
                ))}
              </ul>
            </Widget>
          ) : null}
          {view?.units.map((unit) => (
            <UnitCard
              key={unit.id}
              maxDays={view.maxDays}
              onChanged={(next) => setLoad({ status: "ready", view: next })}
              today={view.today}
              unit={unit}
            />
          ))}
          {view && !view.units.length && !mine.length ? (
            <EmptyState
              description="Chỉ Đội trưởng, Tổ trưởng TC (chính thức), Quản đốc tạo được ủy quyền."
              title="Bạn không có ủy quyền nào"
            />
          ) : null}
        </div>
      )}
    </XuongShell>
  );
};

export default XuongDelegationPage;
