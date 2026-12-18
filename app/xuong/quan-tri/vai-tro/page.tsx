"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Dialog,
  EmptyState,
  Field,
  Icon,
  Input,
  SectionSkeleton,
  Select,
  Textarea,
  Widget,
  WidgetHeader
} from "@/components/ui";
import { V10KpiCard, V10PillTabs } from "@/components/v10/V10Visuals";
import { XuongShell } from "@/components/xuong/XuongShell";
import { useXuongWorkspace } from "@/components/xuong/XuongWorkspace";
import { Toast, useToast } from "@/components/xuong/leave/shared";
import { XUONG_ROLE_LABELS } from "@/lib/xuong/permissions";
import type { XuongOrgUnit, XuongRole } from "@/lib/xuong/types";

interface RoleAssignmentItem {
  readonly id: string;
  readonly role: XuongRole;
  readonly scopeUnitId: string | null;
  readonly validFrom: string;
  readonly validTo: string | null;
  readonly delegatedBy: string | null;
  readonly note: string | null;
}

interface AdminEmployeeRow {
  readonly id: string;
  readonly fullName: string;
  readonly title: string;
  readonly unitId: string | null;
  readonly unitName: string | null;
  readonly username: string | null;
  readonly accountActive: boolean | null;
  readonly mustChangePassword: boolean;
  readonly roles: readonly RoleAssignmentItem[];
}

interface AdminRolesResponse {
  readonly ok: boolean;
  readonly error?: string;
  readonly today: string;
  readonly actorEmployeeId: string;
  readonly permissions: {
    readonly canManageRoles: boolean;
    readonly delegateUnits?: readonly string[];
    readonly canManageAdminRole: boolean;
    readonly canResetPassword: boolean;
    readonly canManageAccountStatus: boolean;
  };
  readonly units: readonly XuongOrgUnit[];
  readonly employees: readonly AdminEmployeeRow[];
}

type FilterMode = "all" | "roles" | "locked";

type ActionModal =
  | { readonly kind: "grant" }
  | { readonly kind: "revoke"; readonly employee: AdminEmployeeRow; readonly roleItem: RoleAssignmentItem }
  | { readonly kind: "reset"; readonly employee: AdminEmployeeRow }
  | { readonly kind: "status"; readonly employee: AdminEmployeeRow; readonly nextActive: boolean };

const ROLE_TONE: Readonly<Record<XuongRole, "info" | "success" | "warning" | "neutral">> = {
  manager: "success",
  deputy_manager: "info",
  unit_head: "info",
  coordinator: "warning",
  admin: "neutral"
};

const normalize = (value: string): string =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

const ASSIGNABLE_ROLES: readonly XuongRole[] = ["unit_head", "coordinator", "deputy_manager", "manager", "admin"];

const XuongAdminRolesPage = (): React.ReactElement => {
  const { state: me } = useXuongWorkspace();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AdminRolesResponse | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [modal, setModal] = useState<ActionModal | null>(null);
  const [busy, setBusy] = useState(false);

  // Form states
  const [targetEmpId, setTargetEmpId] = useState("");
  const [grantRole, setGrantRole] = useState<XuongRole>("unit_head");
  const [grantUnitId, setGrantUnitId] = useState("");
  const [grantValidFrom, setGrantValidFrom] = useState("");
  const [grantValidTo, setGrantValidTo] = useState("");
  const [reason, setReason] = useState("");

  const toast = useToast();

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const response = await fetch("/api/xuong/quan-tri/vai-tro", { cache: "no-store" });
      const payload = (await response.json().catch(() => null)) as AdminRolesResponse | null;
      if (!response.ok || !payload?.ok) {
        setError(payload?.error || "Không tải được danh sách vai trò và tài khoản.");
        setData(null);
      } else {
        setError(null);
        setData(payload);
        setGrantValidFrom((prev) => prev || payload.today);
        setGrantUnitId((prev) => prev || payload.units[0]?.id || "");
        setTargetEmpId((prev) => prev || payload.employees[0]?.id || "");
      }
    } catch {
      setError("Mất kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (me.status !== "ready") return;
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load, me.status]);

  const unitShortMap = useMemo(
    () => new Map((data?.units ?? []).map((u) => [u.id, u.shortName])),
    [data]
  );

  const filtered = useMemo(() => {
    if (!data) return [];
    const term = normalize(query.trim());
    return data.employees.filter((emp) => {
      if (filter === "roles" && emp.roles.length === 0) return false;
      if (filter === "locked" && emp.accountActive !== false && emp.username !== null) return false;
      if (!term) return true;
      return normalize(`${emp.fullName} ${emp.id} ${emp.username ?? ""} ${emp.unitName ?? ""} ${emp.title}`).includes(term);
    });
  }, [data, filter, query]);

  const stats = useMemo(() => {
    const list = data?.employees ?? [];
    const withRoles = list.filter((e) => e.roles.length > 0).length;
    const activeAccounts = list.filter((e) => e.username && e.accountActive !== false).length;
    const lockedAccounts = list.filter((e) => e.username && e.accountActive === false).length;
    return { total: list.length, withRoles, activeAccounts, lockedAccounts };
  }, [data]);

  const openGrant = (): void => {
    setReason("");
    setGrantValidTo("");
    setGrantRole("unit_head");
    if (data?.permissions.delegateUnits?.length && !data.permissions.canManageRoles) {
      const scope = data.permissions.delegateUnits[0];
      setGrantUnitId(scope);
      setTargetEmpId(data.employees.find(e => e.unitId === scope && e.id !== data.actorEmployeeId)?.id ?? "");
    }
    setModal({ kind: "grant" });
  };

  const submitGrant = async (): Promise<void> => {
    setBusy(true);
    try {
      const response = await fetch("/api/xuong/quan-tri/vai-tro", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          employeeId: targetEmpId,
          role: grantRole,
          scopeUnitId: grantRole === "unit_head" ? grantUnitId : null,
          validFrom: grantValidFrom,
          validTo: grantValidTo || null,
          note: reason
        })
      });
      const payload = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !payload?.ok) {
        toast.show(payload?.error || "Không gán được vai trò.");
        return;
      }
      toast.show("Đã gán vai trò mới.");
      setModal(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const submitRevoke = async (employee: AdminEmployeeRow, roleItem: RoleAssignmentItem): Promise<void> => {
    setBusy(true);
    try {
      const response = await fetch("/api/xuong/quan-tri/vai-tro", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: roleItem.id, reason })
      });
      const payload = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !payload?.ok) {
        toast.show(payload?.error || "Không thu hồi được vai trò.");
        return;
      }
      toast.show(`Đã thu hồi vai trò của ${employee.fullName}.`);
      setModal(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const submitResetPassword = async (employee: AdminEmployeeRow): Promise<void> => {
    if (!employee.username) return;
    setBusy(true);
    try {
      const response = await fetch("/api/auth/admin-reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: employee.username, reason })
      });
      const payload = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !payload?.ok) {
        toast.show(payload?.error || "Không đặt lại được mật khẩu.");
        return;
      }
      toast.show(`Đã đặt lại mật khẩu ${employee.username} về 123456 (bắt buộc đổi khi đăng nhập).`);
      setModal(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const submitAccountStatus = async (employee: AdminEmployeeRow, nextActive: boolean): Promise<void> => {
    setBusy(true);
    try {
      const response = await fetch("/api/xuong/quan-tri/tai-khoan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ employeeId: employee.id, active: nextActive, reason })
      });
      const payload = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !payload?.ok) {
        toast.show(payload?.error || "Không cập nhật được trạng thái tài khoản.");
        return;
      }
      toast.show(nextActive ? `Đã mở khóa tài khoản ${employee.fullName}.` : `Đã khóa tài khoản ${employee.fullName}.`);
      setModal(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <XuongShell
      description={data && !data.permissions.canManageRoles ? "Theo dõi người ủy quyền, người nhận quyền và thời hạn hiệu lực." : "Phân quyền theo vai trò và quản lý tài khoản đăng nhập."}
      title={data && !data.permissions.canManageRoles ? "Ủy quyền" : "Vai trò & tài khoản"}
    >
      {() => (
        <div className="flex flex-col gap-4">
          {loading && !data ? <SectionSkeleton label="Đang tải danh sách vai trò và tài khoản…" rows={6} variant="table" /> : null}
          {error ? <Alert tone="danger">{error}</Alert> : null}

          {data && !data.permissions.canManageRoles ? (
            <Widget>
              <WidgetHeader title="Ủy quyền" icon="shield" subtitle={data.permissions.delegateUnits?.length ? "Ủy quyền có thời hạn trong đội" : "Theo dõi người ủy quyền và người nhận quyền"}
                action={data.permissions.delegateUnits?.length ? <Button size="sm" onClick={openGrant}>+ Ủy quyền</Button> : undefined} />
              <div className="overflow-x-auto">
                <table className="v10-table w-full text-sm">
                  <thead><tr><th>Người ủy quyền</th><th>Người nhận</th><th>Đội / Vai trò</th><th>Hiệu lực</th><th>Ghi chú</th><th></th></tr></thead>
                  <tbody>
                    {data.employees.flatMap(e => e.roles.filter(r => r.delegatedBy && r.validTo).map(r => (
                      <tr key={r.id}>
                        <td>{data.employees.find(p => p.id === r.delegatedBy)?.fullName ?? r.delegatedBy}</td>
                        <td>{e.fullName}</td>
                        <td>{unitShortMap.get(r.scopeUnitId ?? "") ?? XUONG_ROLE_LABELS[r.role]}</td>
                        <td>{r.validFrom} – {r.validTo}</td>
                        <td>{r.note || "—"}</td>
                        <td>{r.delegatedBy === data.actorEmployeeId && data.permissions.delegateUnits?.includes(r.scopeUnitId ?? "") ? (
                          <Button size="sm" variant="secondary" onClick={() => { setReason(""); setModal({ kind: "revoke", employee: e, roleItem: r }); }}>Thu hồi</Button>
                        ) : null}</td>
                      </tr>
                    )))}
                  </tbody>
                </table>
                {!data.employees.some(e => e.roles.some(r => r.delegatedBy && r.validTo)) ? <p className="p-3 text-sm text-[var(--text-muted)]">Chưa có ủy quyền.</p> : null}
              </div>
            </Widget>
          ) : data ? (
            <>
              <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
                <V10KpiCard
                  deltaLabel="Nhân sự Xưởng"
                  deltaTone="neutral"
                  icon="people"
                  index={0}
                  label="Tổng nhân sự"
                  value={String(stats.total)}
                />
                <V10KpiCard
                  deltaLabel="Đang hiệu lực"
                  deltaTone="positive"
                  icon="shield"
                  index={1}
                  label="Người giữ vai trò"
                  value={String(stats.withRoles)}
                />
                <V10KpiCard
                  deltaLabel="Sẵn sàng đăng nhập"
                  deltaTone="positive"
                  icon="check"
                  index={2}
                  label="Tài khoản hoạt động"
                  value={String(stats.activeAccounts)}
                />
                <V10KpiCard
                  deltaLabel={stats.lockedAccounts > 0 ? "Đang tạm khóa" : "Không có khóa"}
                  deltaTone={stats.lockedAccounts > 0 ? "warning" : "neutral"}
                  icon="alert"
                  index={3}
                  label="Tài khoản bị khóa"
                  value={String(stats.lockedAccounts)}
                />
              </div>

              <Widget>
                <WidgetHeader
                  action={
                    data.permissions.canManageRoles ? (
                      <Button onClick={openGrant} size="sm">
                        + Gán vai trò / Ủy quyền
                      </Button>
                    ) : undefined
                  }
                  icon="shield"
                  subtitle={`Hiển thị ${filtered.length}/${data.employees.length} nhân sự`}
                  title="Phân quyền & trạng thái tài khoản"
                />

                <div className="v10-toolbar mt-3 justify-between">
                  <V10PillTabs
                    activeKey={filter}
                    ariaLabel="Lọc nhân sự"
                    items={[
                      { key: "all", label: "Tất cả" },
                      { key: "roles", label: "Có vai trò" },
                      { key: "locked", label: "Khóa / chưa nối" }
                    ]}
                    onChange={(k) => setFilter(k as FilterMode)}
                    size="sm"
                  />
                  <label className="v10-input v10-input-group relative flex h-9 w-full items-center gap-2 px-3 sm:w-72">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--text-soft)]" name="search" strokeWidth={1.9} />
                    <input
                      className="min-w-0 flex-1 border-0 bg-transparent text-[13px] font-medium placeholder:text-[var(--text-soft)] focus:outline-none"
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Tìm tên, mã NV, username…"
                      type="search"
                      value={query}
                    />
                  </label>
                </div>

                {filtered.length === 0 ? (
                  <div className="mt-4">
                    <EmptyState description="Thử đổi từ khóa hoặc bộ lọc khác." title="Không có nhân sự phù hợp" />
                  </div>
                ) : (
                  <>
                    <ul className="mt-3 space-y-2.5 md:hidden">
                      {filtered.map((emp) => {
                        const isSelf = emp.id === data.actorEmployeeId;
                        const canActOnAccount =
                          Boolean(emp.username) &&
                          (data.permissions.canResetPassword || data.permissions.canManageAccountStatus);
                        return (
                          <li className="v10-subcard p-3.5" key={emp.id}>
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <p className="text-[14.5px] font-semibold text-[var(--foreground)]">{emp.fullName}</p>
                                <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                                  <span className="tabular-nums">{emp.id}</span> · {emp.title}
                                </p>
                              </div>
                              {emp.username ? (
                                <Badge tone={emp.accountActive === false ? "danger" : "success"}>
                                  {emp.accountActive === false ? "Đã khóa" : "Hoạt động"}
                                </Badge>
                              ) : (
                                <Badge tone="neutral">Chưa nối</Badge>
                              )}
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[var(--text-muted)]">
                              <span>{emp.unitName ?? "—"}</span>
                              {emp.username ? (
                                <span className="font-mono font-semibold text-[var(--foreground)]">@{emp.username}</span>
                              ) : null}
                              {emp.mustChangePassword ? <Badge tone="warning">Cần đổi MK</Badge> : null}
                            </div>

                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                              {emp.roles.length > 0 ? (
                                emp.roles.map((r) => {
                                  const canRevoke =
                                    data.permissions.canManageRoles &&
                                    (r.role !== "admin" || data.permissions.canManageAdminRole) && !(r.role === "unit_head" && r.validTo && r.delegatedBy !== data.actorEmployeeId);
                                  const scopeLabel = r.scopeUnitId ? ` · ${unitShortMap.get(r.scopeUnitId) ?? r.scopeUnitId}` : "";
                                  const expiry = r.validTo ? ` (đến ${r.validTo})` : "";
                                  return (
                                    <span
                                      className="inline-flex items-center gap-1 rounded-full border border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] px-2 py-0.5 text-[12px]"
                                      key={r.id}
                                      title={r.note || undefined}
                                    >
                                      <Badge tone={ROLE_TONE[r.role]}>
                                        {XUONG_ROLE_LABELS[r.role]}
                                        {scopeLabel}
                                      </Badge>
                                      {expiry ? <span className="text-[11px] text-[var(--text-muted)]">{expiry}</span> : null}
                                      {canRevoke ? (
                                        <button
                                          aria-label={`Thu hồi ${XUONG_ROLE_LABELS[r.role]} của ${emp.fullName}`}
                                          className="focus-ring ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-600"
                                          onClick={() => {
                                            setReason("");
                                            setModal({ kind: "revoke", employee: emp, roleItem: r });
                                          }}
                                          type="button"
                                        >
                                          ×
                                        </button>
                                      ) : null}
                                    </span>
                                  );
                                })
                              ) : (
                                <span className="text-[12px] text-[var(--text-soft)]">Vai trò: CBCNV</span>
                              )}
                            </div>

                            {canActOnAccount ? (
                              <div className="mt-2.5 flex flex-wrap justify-end gap-2 border-t border-[var(--v10-card-outer-ring)] pt-2.5">
                                {data.permissions.canResetPassword && emp.username ? (
                                  <Button
                                    disabled={emp.accountActive === false}
                                    onClick={() => {
                                      setReason("");
                                      setModal({ kind: "reset", employee: emp });
                                    }}
                                    size="sm"
                                    variant="secondary"
                                  >
                                    Đặt lại MK
                                  </Button>
                                ) : null}
                                {data.permissions.canManageAccountStatus && emp.username ? (
                                  <Button
                                    disabled={isSelf && emp.accountActive !== false}
                                    onClick={() => {
                                      setReason("");
                                      setModal({
                                        kind: "status",
                                        employee: emp,
                                        nextActive: emp.accountActive === false
                                      });
                                    }}
                                    size="sm"
                                    title={isSelf ? "Không thể tự khóa tài khoản đang đăng nhập" : undefined}
                                    variant={emp.accountActive === false ? "primary" : "danger"}
                                  >
                                    {emp.accountActive === false ? "Mở khóa" : "Khóa"}
                                  </Button>
                                ) : null}
                              </div>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>

                    <div className="v10-table-wrap mt-3 hidden md:block">
                      <table className="v10-table">
                        <thead>
                          <tr>
                            <th>Nhân sự</th>
                            <th>Đơn vị</th>
                            <th>Tài khoản</th>
                            <th>Vai trò hiện hành</th>
                            {(data.permissions.canResetPassword || data.permissions.canManageAccountStatus) ? (
                              <th className="text-right">Thao tác tài khoản</th>
                            ) : null}
                          </tr>
                        </thead>
                        <tbody>
                          {filtered.map((emp) => {
                            const isSelf = emp.id === data.actorEmployeeId;
                            return (
                              <tr key={emp.id}>
                                <td>
                                  <p className="font-semibold text-[var(--foreground)]">{emp.fullName}</p>
                                  <p className="text-[12px] text-[var(--text-muted)]">
                                    <span className="tabular-nums">{emp.id}</span> · {emp.title}
                                  </p>
                                </td>
                                <td className="text-[13px] text-[var(--text-muted)]">{emp.unitName ?? "—"}</td>
                                <td>
                                  {emp.username ? (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-mono text-[12.5px] font-semibold text-[var(--foreground)]">
                                        {emp.username}
                                      </span>
                                      <Badge tone={emp.accountActive === false ? "danger" : "success"}>
                                        {emp.accountActive === false ? "Đã khóa" : "Hoạt động"}
                                      </Badge>
                                      {emp.mustChangePassword ? <Badge tone="warning">Cần đổi MK</Badge> : null}
                                    </div>
                                  ) : (
                                    <span className="text-[12.5px] text-[var(--text-soft)]">Chưa nối tài khoản</span>
                                  )}
                                </td>
                                <td>
                                  {emp.roles.length > 0 ? (
                                    <div className="flex flex-wrap gap-1.5">
                                      {emp.roles.map((r) => {
                                        const canRevoke =
                                          data.permissions.canManageRoles &&
                                          (r.role !== "admin" || data.permissions.canManageAdminRole) && !(r.role === "unit_head" && r.validTo && r.delegatedBy !== data.actorEmployeeId);
                                        const scopeLabel = r.scopeUnitId ? ` · ${unitShortMap.get(r.scopeUnitId) ?? r.scopeUnitId}` : "";
                                        const expiry = r.validTo ? ` (đến ${r.validTo})` : "";
                                        return (
                                          <span
                                            className="inline-flex items-center gap-1 rounded-full border border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] px-2 py-0.5 text-[12px]"
                                            key={r.id}
                                            title={r.note || undefined}
                                          >
                                            <Badge tone={ROLE_TONE[r.role]}>
                                              {XUONG_ROLE_LABELS[r.role]}
                                              {scopeLabel}
                                            </Badge>
                                            {expiry ? <span className="text-[11px] text-[var(--text-muted)]">{expiry}</span> : null}
                                            {canRevoke ? (
                                              <button
                                                aria-label={`Thu hồi ${XUONG_ROLE_LABELS[r.role]} của ${emp.fullName}`}
                                                className="focus-ring ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-600"
                                                onClick={() => {
                                                  setReason("");
                                                  setModal({ kind: "revoke", employee: emp, roleItem: r });
                                                }}
                                                type="button"
                                              >
                                                ×
                                              </button>
                                            ) : null}
                                          </span>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <span className="text-[12.5px] text-[var(--text-soft)]">CBCNV</span>
                                  )}
                                </td>
                                {(data.permissions.canResetPassword || data.permissions.canManageAccountStatus) ? (
                                  <td>
                                    <div className="flex flex-wrap justify-end gap-1.5">
                                      {data.permissions.canResetPassword && emp.username ? (
                                        <Button
                                          disabled={emp.accountActive === false}
                                          onClick={() => {
                                            setReason("");
                                            setModal({ kind: "reset", employee: emp });
                                          }}
                                          size="sm"
                                          variant="secondary"
                                        >
                                          Đặt lại MK
                                        </Button>
                                      ) : null}
                                      {data.permissions.canManageAccountStatus && emp.username ? (
                                        <Button
                                          disabled={isSelf && emp.accountActive !== false}
                                          onClick={() => {
                                            setReason("");
                                            setModal({
                                              kind: "status",
                                              employee: emp,
                                              nextActive: emp.accountActive === false
                                            });
                                          }}
                                          size="sm"
                                          title={isSelf ? "Không thể tự khóa tài khoản đang đăng nhập" : undefined}
                                          variant={emp.accountActive === false ? "primary" : "danger"}
                                        >
                                          {emp.accountActive === false ? "Mở khóa" : "Khóa"}
                                        </Button>
                                      ) : null}
                                    </div>
                                  </td>
                                ) : null}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </Widget>
            </>
          ) : null}

          {modal?.kind === "grant" && data ? (
            <Dialog
              description="Vai trò có ngày kết thúc được xem là ủy quyền có thời hạn và tự hết quyền sau ngày đó."
              onClose={() => !busy && setModal(null)}
              title={data.permissions.canManageRoles ? "Gán vai trò" : "Ủy quyền trong đội"}
            >
              <div className="flex flex-col gap-3">
                <Field label="Nhân sự">
                  <Select onChange={(e) => setTargetEmpId(e.target.value)} value={targetEmpId}>
                    {data.employees.filter(e => data.permissions.canManageRoles || (e.id !== data.actorEmployeeId && e.unitId === grantUnitId)).map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName} ({e.id}) {e.unitName ? `· ${e.unitName}` : ""}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Vai trò">
                  <Select onChange={(e) => setGrantRole(e.target.value as XuongRole)} value={grantRole}>
                    {ASSIGNABLE_ROLES.filter((r) => data.permissions.canManageRoles ? (r !== "admin" || data.permissions.canManageAdminRole) : r === "unit_head").map((r) => (
                      <option key={r} value={r}>
                        {XUONG_ROLE_LABELS[r]}
                      </option>
                    ))}
                  </Select>
                </Field>
                {grantRole === "unit_head" ? (
                  <Field label="Đơn vị phụ trách">
                    <Select onChange={(e) => setGrantUnitId(e.target.value)} value={grantUnitId}>
                      {data.units.filter(u => data.permissions.canManageRoles || data.permissions.delegateUnits?.includes(u.id)).map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ) : null}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Hiệu lực từ ngày">
                    <Input onChange={(e) => setGrantValidFrom(e.target.value)} type="date" value={grantValidFrom} />
                  </Field>
                  <Field hint={data.permissions.canManageRoles ? "Để trống nếu dài hạn" : "Bắt buộc có ngày kết thúc"} label="Đến ngày (ủy quyền)">
                    <Input onChange={(e) => setGrantValidTo(e.target.value)} type="date" value={grantValidTo} />
                  </Field>
                </div>
                <Field label="Lý do / Ghi chú (ghi Nhật ký)">
                  <Textarea
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Ví dụ: Ủy quyền Phó Quản đốc đi công tác tuần 51…"
                    rows={2}
                    value={reason}
                  />
                </Field>
                <div className="mt-2 flex justify-end gap-2">
                  <Button disabled={busy} onClick={() => setModal(null)} variant="secondary">
                    Hủy
                  </Button>
                  <Button disabled={busy || (!data.permissions.canManageRoles && !grantValidTo) || (data.permissions.canManageRoles && grantRole === "unit_head" && !!grantValidTo && !data.permissions.delegateUnits?.includes(grantUnitId)) || !targetEmpId} onClick={() => void submitGrant()}>
                    Xác nhận gán vai trò
                  </Button>
                </div>
              </div>
            </Dialog>
          ) : null}

          {modal?.kind === "revoke" ? (
            <Dialog
              description={`Thu hồi vai trò "${XUONG_ROLE_LABELS[modal.roleItem.role]}" của ${modal.employee.fullName}.`}
              eyebrowTone="danger"
              onClose={() => !busy && setModal(null)}
              title="Thu hồi vai trò"
            >
              <div className="flex flex-col gap-3">
                <Field label="Lý do thu hồi (bắt buộc)">
                  <Textarea
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Nhập lý do thu hồi vai trò…"
                    rows={2}
                    value={reason}
                  />
                </Field>
                <div className="flex justify-end gap-2">
                  <Button disabled={busy} onClick={() => setModal(null)} variant="secondary">
                    Hủy
                  </Button>
                  <Button
                    disabled={busy || !reason.trim()}
                    onClick={() => void submitRevoke(modal.employee, modal.roleItem)}
                    variant="danger"
                  >
                    Xác nhận thu hồi
                  </Button>
                </div>
              </div>
            </Dialog>
          ) : null}

          {modal?.kind === "reset" ? (
            <Dialog
              description={`Đặt lại mật khẩu tài khoản "${modal.employee.username}" (${modal.employee.fullName}) về 123456. Người dùng bắt buộc phải đổi mật khẩu ngay khi đăng nhập lại.`}
              eyebrowTone="danger"
              onClose={() => !busy && setModal(null)}
              title="Đặt lại mật khẩu CBCNV"
            >
              <div className="flex flex-col gap-3">
                <Field label="Lý do đặt lại (bắt buộc, lưu Nhật ký)">
                  <Textarea
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Ví dụ: Nhân viên quên mật khẩu, yêu cầu trực tiếp qua điện thoại…"
                    rows={2}
                    value={reason}
                  />
                </Field>
                <div className="flex justify-end gap-2">
                  <Button disabled={busy} onClick={() => setModal(null)} variant="secondary">
                    Hủy
                  </Button>
                  <Button
                    disabled={busy || !reason.trim()}
                    onClick={() => void submitResetPassword(modal.employee)}
                    variant="danger"
                  >
                    Xác nhận đặt lại mật khẩu
                  </Button>
                </div>
              </div>
            </Dialog>
          ) : null}

          {modal?.kind === "status" ? (
            <Dialog
              description={
                modal.nextActive
                  ? `Mở khóa lại tài khoản "${modal.employee.username}" (${modal.employee.fullName}).`
                  : `Khóa tài khoản "${modal.employee.username}" (${modal.employee.fullName}) — người này sẽ không thể đăng nhập cho tới khi được mở khóa.`
              }
              eyebrowTone={modal.nextActive ? "primary" : "danger"}
              onClose={() => !busy && setModal(null)}
              title={modal.nextActive ? "Mở khóa tài khoản" : "Khóa tài khoản"}
            >
              <div className="flex flex-col gap-3">
                <Field label="Lý do (bắt buộc, lưu Nhật ký)">
                  <Textarea
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={modal.nextActive ? "Ví dụ: Nhận công tác trở lại…" : "Ví dụ: Nghỉ việc / điều chuyển đơn vị…"}
                    rows={2}
                    value={reason}
                  />
                </Field>
                <div className="flex justify-end gap-2">
                  <Button disabled={busy} onClick={() => setModal(null)} variant="secondary">
                    Hủy
                  </Button>
                  <Button
                    disabled={busy || !reason.trim()}
                    onClick={() => void submitAccountStatus(modal.employee, modal.nextActive)}
                    variant={modal.nextActive ? "primary" : "danger"}
                  >
                    {modal.nextActive ? "Xác nhận mở khóa" : "Xác nhận khóa tài khoản"}
                  </Button>
                </div>
              </div>
            </Dialog>
          ) : null}

          <Toast message={toast.message} />
        </div>
      )}
    </XuongShell>
  );
};

export default XuongAdminRolesPage;
