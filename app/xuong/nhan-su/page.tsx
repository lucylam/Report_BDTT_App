"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Badge, EmptyState, Input, SectionSkeleton, Widget, WidgetHeader } from "@/components/ui";
import { XuongShell } from "@/components/xuong/XuongShell";
import { useXuongMe } from "@/hooks/useXuongMe";
import { cn } from "@/lib/ui";
import { XUONG_ROLE_LABELS } from "@/lib/xuong/permissions";
import type { PersonnelView } from "@/lib/xuong/personnel";

type LoadState =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly view: PersonnelView }
  | { readonly status: "error"; readonly message: string };

const normalize = (value: string): string =>
  value.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

const XuongPersonnelPage = (): React.ReactElement => {
  const me = useXuongMe();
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

  return (
    <XuongShell
      description="Danh sách lấy từ danh sách nhân sự Xưởng. Chỉ đọc ở giai đoạn 0; không lưu CCCD, ngày sinh, địa chỉ."
      eyebrow="Nhân sự"
      state={me}
      title={rolesOnly ? "Vai trò & phạm vi" : "Danh sách nhân sự"}
    >
      {() => (
        <Widget>
          <WidgetHeader
            icon="people"
            subtitle={view ? `${filtered.length} / ${view.employees.length} người` : undefined}
            title={rolesOnly ? "Người có vai trò" : "Nhân sự theo đơn vị"}
          />
          <div className="flex flex-col gap-3 px-4 pb-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo đơn vị">
              {[{ id: "all", name: "Tất cả" }, ...unitsWithPeople].map((unit) => (
                <button
                  aria-pressed={unitFilter === unit.id}
                  className={cn(
                    "focus-ring min-h-11 rounded-xl border px-3 text-sm font-semibold",
                    unitFilter === unit.id
                      ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--foreground)]"
                      : "border-[var(--line)] text-[var(--text-muted)]"
                  )}
                  key={unit.id}
                  onClick={() => setUnitFilter(unit.id)}
                  type="button"
                >
                  {unit.name}
                </button>
              ))}
              {view?.showRoles ? (
                <button
                  aria-pressed={rolesOnly}
                  className={cn(
                    "focus-ring min-h-11 rounded-xl border px-3 text-sm font-semibold",
                    rolesOnly
                      ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--foreground)]"
                      : "border-[var(--line)] text-[var(--text-muted)]"
                  )}
                  onClick={() => setRolesOverride({ xem, value: !rolesOnly })}
                  type="button"
                >
                  Chỉ người có vai trò
                </button>
              ) : null}
            </div>
            <label className="block max-w-md">
              <span className="sr-only">Tìm theo tên, mã NV, chức danh</span>
              <Input
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm theo tên, mã NV, chức danh"
                type="search"
                value={search}
              />
            </label>

            {load.status === "loading" ? <SectionSkeleton label="Đang tải danh sách nhân sự…" rows={6} /> : null}
            {load.status === "error" ? <Alert tone="danger">{load.message}</Alert> : null}
            {view && filtered.length === 0 ? (
              <EmptyState description="Thử bỏ bớt điều kiện lọc." title="Không có người phù hợp" />
            ) : null}

            {view && filtered.length > 0 ? (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-sm">
                    <caption className="sr-only">Danh sách nhân sự</caption>
                    <thead>
                      <tr className="border-b border-[var(--line)] text-left text-xs uppercase text-[var(--text-soft)]">
                        <th className="px-2 py-2" scope="col">Mã NV</th>
                        <th className="px-2 py-2" scope="col">Họ tên</th>
                        <th className="px-2 py-2" scope="col">Chức danh</th>
                        <th className="px-2 py-2" scope="col">Đơn vị</th>
                        <th className="px-2 py-2" scope="col">Chế độ</th>
                        <th className="px-2 py-2" scope="col">Vai trò</th>
                        {view.showRoles ? <th className="px-2 py-2" scope="col">Tài khoản</th> : null}
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((employee) => (
                        <tr className="border-b border-[var(--line-soft)]" key={employee.id}>
                          <td className="px-2 py-2 font-mono tabular-nums">{employee.id}</td>
                          <td className="px-2 py-2 font-semibold text-[var(--foreground)]">{employee.fullName}</td>
                          <td className="px-2 py-2">{employee.title}</td>
                          <td className="px-2 py-2">{unitNames.get(employee.unitId ?? "") ?? "—"}</td>
                          <td className="px-2 py-2">
                            {employee.workMode === "shift" ? `Ca${employee.crew ? ` · kíp ${employee.crew}` : ""}` : "Hành chính"}
                          </td>
                          <td className="px-2 py-2">
                            <div className="flex flex-wrap gap-1">
                              {employee.roles.map((item) => (
                                <Badge key={`${item.role}-${item.scopeUnitId ?? "all"}`} tone="primary">
                                  {XUONG_ROLE_LABELS[item.role]}
                                </Badge>
                              ))}
                            </div>
                          </td>
                          {view.showRoles ? (
                            <td className="px-2 py-2">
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
                <ul className="grid gap-2 md:hidden">
                  {filtered.map((employee) => (
                    <li className="rounded-xl border border-[var(--line)] p-3" key={employee.id}>
                      <p className="font-semibold text-[var(--foreground)]">{employee.fullName}</p>
                      <p className="text-sm text-[var(--text-muted)]">
                        {employee.id} · {employee.title} · {unitNames.get(employee.unitId ?? "") ?? "—"}
                      </p>
                      {employee.roles.length > 0 || view.showRoles ? (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {employee.roles.map((item) => (
                            <Badge key={`${item.role}-${item.scopeUnitId ?? "all"}`} tone="primary">
                              {XUONG_ROLE_LABELS[item.role]}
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
