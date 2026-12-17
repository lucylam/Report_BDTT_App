"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Badge, EmptyState, Icon, SectionSkeleton, Widget, WidgetHeader } from "@/components/ui";
import { V10PillTabs } from "@/components/v10/V10Visuals";
import { XuongShell } from "@/components/xuong/XuongShell";
import { useXuongWorkspace } from "@/components/xuong/XuongWorkspace";
import { cn } from "@/lib/ui";
import { xuongRoleLabel } from "@/lib/xuong/permissions";
import type { PersonnelView } from "@/lib/xuong/personnel";

type LoadState =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly view: PersonnelView }
  | { readonly status: "error"; readonly message: string };

const normalize = (value: string): string =>
  value.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

const XuongPersonnelPage = (): React.ReactElement => {
  const { state: me } = useXuongWorkspace();
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [search, setSearch] = useState("");
  const [unitFilter, setUnitFilter] = useState("all");
  const xem = useSearchParams().get("xem");
  // Mặc định theo link (?xem=vai-tro); người dùng bấm nút thì ghi đè cho đến khi link đổi.
  const [rolesOverride, setRolesOverride] = useState<{ readonly xem: string | null; readonly value: boolean } | null>(null);
  const rolesOnly = rolesOverride && rolesOverride.xem === xem ? rolesOverride.value : xem === "vai-tro";

  const fetchView = useCallback(async (): Promise<void> => {
    try {
      const response = await fetch("/api/xuong/nhan-su", { cache: "no-store" });
      const payload = (await response.json().catch(() => null)) as
        | (PersonnelView & { readonly ok?: boolean; readonly error?: string })
        | null;
      if (!response.ok || !payload?.ok) {
        setLoad({ status: "error", message: payload?.error || "Không tải được danh sách nhân sự." });
        return;
      }
      setLoad({ status: "ready", view: payload });
    } catch {
      setLoad({ status: "error", message: "Mất kết nối máy chủ." });
    }
  }, []);

  useEffect(() => {
    if (me.status !== "ready") return;
    const timerId = window.setTimeout(() => {
      void fetchView();
    }, 0);
    return () => window.clearTimeout(timerId);
  }, [fetchView, me.status]);

  const view = load.status === "ready" ? load.view : null;
  const unitNames = useMemo(
    () => new Map((view?.units ?? []).map((unit) => [unit.id, unit.name])),
    [view]
  );
  const filtered = useMemo(() => {
    if (!view) return [];
    const term = normalize(search.trim());
    return view.employees.filter(
      (employee) =>
        (unitFilter === "all" || employee.unitId === unitFilter) &&
        (!rolesOnly || employee.roles.length > 0) &&
        (!term || normalize(`${employee.fullName} ${employee.id} ${employee.title}`).includes(term))
    );
  }, [rolesOnly, search, unitFilter, view]);
  const unitsWithPeople = (view?.units ?? []).filter((unit) =>
    view?.employees.some((employee) => employee.unitId === unit.id)
  );
  const unitTabs = useMemo(
    () => [{ key: "all", label: "Tất cả" }, ...unitsWithPeople.map((unit) => ({ key: unit.id, label: unit.name }))],
    [unitsWithPeople]
  );

  return (
    <XuongShell
      description="Danh sách lấy từ danh sách nhân sự Xưởng. Chỉ đọc ở giai đoạn 0; không lưu CCCD, ngày sinh, địa chỉ."
      title={rolesOnly ? "Vai trò & phạm vi" : "Danh sách nhân sự"}
    >
      {() => (
        <Widget>
          <WidgetHeader
            icon="people"
            subtitle={view ? `${filtered.length} / ${view.employees.length} người` : undefined}
            title={rolesOnly ? "Người có vai trò" : "Nhân sự theo đơn vị"}
          />
          <div className="flex flex-col gap-4">
            <div className="v10-toolbar justify-between">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc theo đơn vị">
                <V10PillTabs
                  activeKey={unitFilter}
                  ariaLabel="Lọc theo đơn vị"
                  items={unitTabs}
                  onChange={setUnitFilter}
                  size="sm"
                />
                {view?.showRoles ? (
                  <button
                    aria-pressed={rolesOnly}
                    className={cn(
                      "focus-ring pressable inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[0.7812rem] font-semibold transition-colors",
                      rolesOnly
                        ? "border-[var(--v10-emerald)] bg-[var(--v10-emerald-soft)] text-[var(--primary-strong)]"
                        : "border-[var(--v10-card-outer-ring)] bg-white/60 text-[var(--text-muted)] hover:border-[var(--v10-card-hover-border)] hover:text-[var(--foreground)] dark:bg-white/[0.04]"
                    )}
                    onClick={() => setRolesOverride({ xem, value: !rolesOnly })}
                    type="button"
                  >
                    <Icon className="h-3.5 w-3.5" name="shield" strokeWidth={1.85} />
                    <span>Chỉ người có vai trò</span>
                  </button>
                ) : null}
              </div>
              <label className="v10-input v10-input-group relative flex h-9 w-full items-center gap-2 px-3 sm:w-72">
                <span className="sr-only">Tìm theo tên, mã NV, chức danh</span>
                <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--text-soft)]" name="search" strokeWidth={1.9} />
                <input
                  className="min-w-0 flex-1 border-0 bg-transparent text-[0.8125rem] font-medium placeholder:text-[var(--text-soft)] focus:outline-none"
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Tìm theo tên, mã NV, chức danh"
                  type="search"
                  value={search}
                />
              </label>
            </div>

            {load.status === "loading" ? <SectionSkeleton label="Đang tải danh sách nhân sự…" rows={6} /> : null}
            {load.status === "error" ? <Alert tone="danger">{load.message}</Alert> : null}
            {view && filtered.length === 0 ? (
              <EmptyState description="Thử bỏ bớt điều kiện lọc." title="Không có người phù hợp" />
            ) : null}

            {view && filtered.length > 0 ? (
              <>
                <div className="v10-table-wrap hidden md:block">
                  <table className="v10-table">
                    <caption className="sr-only">Danh sách nhân sự</caption>
                    <thead>
                      <tr>
                        <th scope="col">Mã NV</th>
                        <th scope="col">Họ tên</th>
                        <th scope="col">Chức danh</th>
                        <th scope="col">Đơn vị</th>
                        <th scope="col">Chế độ</th>
                        <th scope="col">Vai trò</th>
                        {view.showRoles ? <th scope="col">Tài khoản</th> : null}
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((employee) => (
                        <tr key={employee.id}>
                          <td className="v10-nowrap font-mono text-[0.7812rem] tabular-nums text-[var(--text-muted)]">{employee.id}</td>
                          <td className="font-semibold text-[var(--foreground)]">{employee.fullName}</td>
                          <td className="text-[var(--text-muted)]">{employee.title}</td>
                          <td>{unitNames.get(employee.unitId ?? "") ?? "—"}</td>
                          <td className="v10-nowrap text-[0.8125rem] text-[var(--text-muted)]">
                            {employee.workMode === "shift" ? `Ca${employee.crew ? ` · kíp ${employee.crew}` : ""}` : "Hành chính"}
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-1">
                              {employee.roles.map((item) => (
                                <Badge key={`${item.role}-${item.scopeUnitId ?? "all"}-${item.scopeCrew ?? ""}-${item.validFrom}`} tone="primary">
                                  {xuongRoleLabel(item.role, item.scopeUnitId, item.scopeCrew)}
                                  {item.delegatedBy ? ` · ủy quyền${item.validTo ? ` đến ${item.validTo.slice(8, 10)}/${item.validTo.slice(5, 7)}` : ""}` : ""}
                                </Badge>
                              ))}
                            </div>
                          </td>
                          {view.showRoles ? (
                            <td>
                              {employee.hasAccount ? (
                                <Badge tone="success">Đã nối</Badge>
                              ) : (
                                <Badge tone="warning">Chưa nối</Badge>
                              )}
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="grid gap-2.5 md:hidden">
                  {filtered.map((employee) => (
                    <li className="v10-subcard p-3.5" key={employee.id}>
                      <p className="text-[0.875rem] font-semibold text-[var(--foreground)]">{employee.fullName}</p>
                      <p className="mt-0.5 text-[0.7812rem] text-[var(--text-muted)]">
                        {employee.id} · {employee.title} · {unitNames.get(employee.unitId ?? "") ?? "—"}
                      </p>
                      {employee.roles.length > 0 || view.showRoles ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {employee.roles.map((item) => (
                            <Badge key={`${item.role}-${item.scopeUnitId ?? "all"}-${item.scopeCrew ?? ""}-${item.validFrom}`} tone="primary">
                              {xuongRoleLabel(item.role, item.scopeUnitId, item.scopeCrew)}
                                  {item.delegatedBy ? ` · ủy quyền${item.validTo ? ` đến ${item.validTo.slice(8, 10)}/${item.validTo.slice(5, 7)}` : ""}` : ""}
                            </Badge>
                          ))}
                          {view.showRoles ? (
                            <Badge tone={employee.hasAccount ? "success" : "warning"}>
                              {employee.hasAccount ? "Đã nối tài khoản" : "Chưa nối tài khoản"}
                            </Badge>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        </Widget>
      )}
    </XuongShell>
  );
};

export default XuongPersonnelPage;
