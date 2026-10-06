"use client";

import { useMemo, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  Field,
  Icon,
  Select
} from "@/components/ui";
import {
  ORG_ROLE_VALUES,
  formatSubgroupLabel,
  getOrgRoleLabel
} from "@/lib/organization";
import type { CampaignGroup, CampaignSubgroup, CampaignSummary, OrgRole, Profile } from "@/types/domain";

interface PersonnelEditorDialogProps {
  readonly profile: Profile;
  readonly profiles: readonly Profile[];
  readonly campaign: CampaignSummary;
  readonly memberId: string;
  readonly groups: readonly CampaignGroup[];
  readonly subgroups: readonly CampaignSubgroup[];
  readonly canResetPassword: boolean;
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

const groupLevelRoles: readonly OrgRole[] = [
  "toTruong",
  "nhomTruong",
  "nhomPho",
  "supervisor"
];

const editableRoles = ORG_ROLE_VALUES;

const readError = async (response: Response, fallback: string): Promise<string> => {
  const payload = (await response.json().catch(() => null)) as
    | { readonly error?: string }
    | null;
  return payload?.error || fallback;
};

export const PersonnelEditorDialog = ({
  profile,
  profiles,
  campaign,
  memberId,
  groups,
  subgroups,
  canResetPassword,
  onClose,
  onSaved
}: PersonnelEditorDialogProps): React.ReactElement => {
  const initialGroupId = groups.find((group) => group.name === profile.orgGroup)?.id ?? groups[0]?.id ?? "";
  const [groupId, setGroupId] = useState(initialGroupId);
  const [subgroupId, setSubgroupId] = useState(
    subgroups.find((subgroup) => subgroup.groupId === initialGroupId && subgroup.name === profile.subgroup)?.id ?? ""
  );
  const [orgRole, setOrgRole] = useState<OrgRole>(profile.orgRole);
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");
  const [message, setMessage] = useState("");
  const [resetStatus, setResetStatus] = useState<
    "idle" | "confirming" | "saving" | "success" | "error"
  >("idle");
  const [resetMessage, setResetMessage] = useState("");
  const subgroupOptions = useMemo(() => subgroups.filter((subgroup) => subgroup.groupId === groupId), [groupId, subgroups]);
  const selectedGroup = groups.find((group) => group.id === groupId);
  const selectedSubgroup = subgroupOptions.find((subgroup) => subgroup.id === subgroupId);

  const changeGroup = (nextGroupId: string): void => {
    const nextSubgroups = subgroups.filter((subgroup) => subgroup.groupId === nextGroupId);
    setGroupId(nextGroupId);
    setSubgroupId((current) => {
      if (groupLevelRoles.includes(orgRole)) return "";
      if (nextSubgroups.some((subgroup) => subgroup.id === current)) return current;
      return orgRole === "pnt" ? nextSubgroups[0]?.id ?? "" : "";
    });
  };

  const changeRole = (nextRole: OrgRole): void => {
    setOrgRole(nextRole);
    if (groupLevelRoles.includes(nextRole)) {
      setSubgroupId("");
    } else if (nextRole === "pnt" && !subgroupId) {
      setSubgroupId(subgroupOptions[0]?.id ?? "");
    }
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setStatus("saving");
    setMessage("");
    try {
      const response = await fetch("/api/personnel", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          campaignId: campaign.id,
          expectedVersion: campaign.version,
          memberId,
          groupId,
          subgroupId: subgroupId || null,
          roleCode: orgRole
        })
      });
      if (!response.ok) {
        throw new Error(
          await readError(response, "Không cập nhật được cơ cấu nhân sự.")
        );
      }
      await onSaved();
    } catch (error) {
      setStatus("error");
      setMessage(
        error instanceof Error ? error.message : "Không cập nhật được cơ cấu nhân sự."
      );
    }
  };

  const resetPassword = async (): Promise<void> => {
    setResetStatus("saving");
    setResetMessage("");
    try {
      const response = await fetch("/api/auth/admin-reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: profile.username })
      });
      if (!response.ok) {
        throw new Error(
          await readError(response, "Không đặt lại được mật khẩu.")
        );
      }
      setResetStatus("success");
      setResetMessage(
        `Đã đặt lại mật khẩu ${profile.username} về 123456. Người dùng phải đổi mật khẩu khi đăng nhập.`
      );
    } catch (error) {
      setResetStatus("error");
      setResetMessage(
        error instanceof Error ? error.message : "Không đặt lại được mật khẩu."
      );
    }
  };

  const isBusy = status === "saving" || resetStatus === "saving";

  return (
    <Dialog
      className="max-h-[calc(100dvh-1rem)] overflow-y-auto sm:max-w-xl"
      description="Chỉnh cơ cấu hoặc đặt lại mật khẩu tài khoản."
      eyebrow="Quản trị nhân sự"
      onClose={isBusy ? () => undefined : onClose}
      title="Quản lý nhân sự"
    >
      <form className="mt-5" onSubmit={(event) => void submit(event)}>
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface-muted)] p-4">
          <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 items-start gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-field)] bg-[var(--primary-soft)] text-[var(--primary-strong)]">
                <Icon name="account" />
              </span>
              <div className="min-w-0">
                <p className="break-words text-base font-semibold text-[var(--foreground)]">
                  {profile.fullName}
                </p>
                <p className="mt-1 break-words text-sm font-medium text-[var(--text-muted)]">
                  {profile.username} · Mã NV {profile.employeeCode || "—"}
                </p>
              </div>
            </div>

            {canResetPassword && resetStatus !== "confirming" ? (
              <Button
                className="w-full sm:ml-auto sm:w-auto"
                disabled={isBusy}
                onClick={() => {
                  setResetMessage("");
                  setResetStatus("confirming");
                }}
                size="sm"
                variant="danger"
              >
                Đặt lại mật khẩu
              </Button>
            ) : null}
          </div>

          {canResetPassword && resetStatus === "confirming" ? (
            <div className="mt-4 rounded-[var(--radius-field)] border border-[var(--danger)] bg-[var(--danger-soft)] p-3">
              <p className="text-sm font-semibold leading-5 text-[var(--danger)]">
                Đặt mật khẩu của {profile.fullName} về 123456?
              </p>
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <Button
                  onClick={() => setResetStatus("idle")}
                  size="sm"
                  variant="secondary"
                >
                  Hủy
                </Button>
                <Button
                  onClick={() => void resetPassword()}
                  size="sm"
                  variant="danger"
                >
                  Xác nhận đặt lại
                </Button>
              </div>
            </div>
          ) : null}

          {resetMessage ? (
            <Alert
              className="mt-3"
              tone={resetStatus === "success" ? "success" : "danger"}
            >
              {resetMessage}
            </Alert>
          ) : null}
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <Field className="md:col-span-2" label="Nhóm công tác">
            <Select onChange={(event) => changeGroup(event.target.value)} value={groupId}>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>{group.name}</option>
              ))}
            </Select>
          </Field>

          <Field label="Vai trò">
            <Select
              onChange={(event) => changeRole(event.target.value as OrgRole)}
              value={orgRole}
            >
              {editableRoles.map((role) => (
                <option key={role} value={role}>{getOrgRoleLabel(role)}</option>
              ))}
            </Select>
          </Field>

          <Field
            hint={groupLevelRoles.includes(orgRole) ? "Vai trò cấp nhóm không cần phân nhóm." : undefined}
            label="Phân nhóm"
          >
            <Select
              disabled={groupLevelRoles.includes(orgRole)}
              onChange={(event) => setSubgroupId(event.target.value)}
              required={orgRole === "pnt"}
              value={subgroupId}
            >
              {orgRole !== "pnt" ? <option value="">Không phân nhóm</option> : null}
              {subgroupOptions.map((item) => (
                <option key={item.id} value={item.id}>{formatSubgroupLabel(selectedGroup?.name ?? "", item.name, profiles)}</option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="mt-4 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="text-xs font-semibold uppercase text-[var(--primary-strong)]">Phạm vi sau thay đổi</p>
          <p className="mt-2 text-sm font-semibold text-[var(--foreground)]">{getOrgRoleLabel(orgRole)} · {selectedGroup?.name ?? "Chưa chọn nhóm"}</p>
          <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">{selectedSubgroup?.name || "Không phân nhóm"} · áp dụng riêng cho {campaign.code}</p>
        </div>

        <Alert className="mt-4" tone="warning">
          Task đang giao vẫn giữ nguyên người thực hiện. Chức năng này không tự chuyển hoặc xóa WorkOrder.
        </Alert>
        {message ? <Alert className="mt-3" tone="danger">{message}</Alert> : null}

        <div className="mt-5 flex flex-col-reverse gap-2 border-t border-[var(--line)] pt-4 md:flex-row md:justify-end">
          <Button disabled={isBusy} onClick={onClose} variant="secondary">
            Đóng
          </Button>
          <Button disabled={isBusy} type="submit">
            <Icon
              className={status === "saving" ? "motion-safe:animate-spin" : undefined}
              name={status === "saving" ? "loading" : "check"}
            />
            {status === "saving" ? "Đang lưu..." : "Lưu thay đổi"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
