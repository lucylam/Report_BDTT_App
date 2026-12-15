"use client";

import { useMemo, useState } from "react";
import { Alert, Button, Dialog, Field, Input, Select, Textarea } from "@/components/ui";
import type { TaskRow } from "@/components/admin/tasks/taskTableModel";
import { getOperationalReportDate, getPlanReportDate } from "@/lib/date";
import {
  getLeaderTaskLocations,
  getMissingLeaderTaskCreateFields,
  getMissingLeaderTaskEditFields,
  getLeaderTaskSpecialties,
  inferLeaderTaskOrg,
  inferLeaderTaskSpecialty
} from "@/lib/leaderTaskCreate";
import { resolveTaskReporterId } from "@/lib/taskReporter";
import { formatSubgroupLabel, getOrgTaskSubgroup } from "@/lib/organization";
import type { AppData, Profile } from "@/types/domain";

interface LeaderTaskManagerProps {
  readonly data: AppData;
  readonly row: TaskRow | null;
  readonly onChanged: () => Promise<void>;
  readonly showCreate?: boolean;
  readonly canDelete?: boolean;
}

type DialogMode = "create" | "edit" | "reassign" | "cancel" | "report" | "delete" | null;
type OpenDialogMode = Exclude<DialogMode, null>;

interface ApiPayload {
  readonly action: "create" | "edit" | "reassign" | "cancel" | "updateReport";
  readonly [key: string]: unknown;
}

const postLeaderAction = async (payload: ApiPayload): Promise<void> => {
  const response = await fetch("/api/tasks/leader", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  const result = (await response.json().catch(() => ({}))) as {
    readonly error?: string;
  };
  if (!response.ok) {
    throw new Error(result.error || "Không thực hiện được thao tác quản lý task.");
  }
};

const deleteTask = async (
  taskId: string,
  confirmation: string,
  campaignId?: string,
  campaignVersion?: number
): Promise<void> => {
  const response = await fetch("/api/tasks/delete", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ taskId, confirmation, campaignId, campaignVersion })
  });
  const result = (await response.json().catch(() => ({}))) as {
    readonly error?: string;
    readonly warning?: string;
  };
  if (!response.ok) {
    throw new Error(result.error || "Không xóa được hạng mục.");
  }
  if (result.warning) console.warn("[LeaderTaskManager.deleteTask]", result.warning);
};

const getMemberOptions = (data: AppData): Profile[] =>
  data.profiles
    .filter((profile) => profile.canLogin && !profile.isPlaceholder)
    .sort((left, right) => left.fullName.localeCompare(right.fullName, "vi"));

export const LeaderTaskManager = ({
  data,
  row,
  onChanged,
  showCreate = false,
  canDelete = false
}: LeaderTaskManagerProps): React.ReactElement => {
  const members = useMemo(() => getMemberOptions(data), [data]);
  const [locations, setLocations] = useState(() => getLeaderTaskLocations(data.tasks));
  const planReportDate = getPlanReportDate(data.tasks);
  const operationalReportDate = getOperationalReportDate();
  const [mode, setMode] = useState<DialogMode>(null);
  const [assigneeUsername, setAssigneeUsername] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [reportDate, setReportDate] = useState(operationalReportDate);
  const [percent, setPercent] = useState("0");
  const [note, setNote] = useState("");
  const [taskName, setTaskName] = useState("");
  const [tagname, setTagname] = useState("");
  const [wo, setWo] = useState("");
  const [duration, setDuration] = useState("");
  const [unit, setUnit] = useState("");
  const [section, setSection] = useState("");
  const [priority, setPriority] = useState("2");
  const [progressMode, setProgressMode] = useState<"continuous" | "binary">("continuous");
  const [specialtyGroup, setSpecialtyGroup] = useState("");
  const [startDate, setStartDate] = useState(planReportDate);
  const [finishDate, setFinishDate] = useState(planReportDate);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const sections = locations.find((location) => location.unit === unit)?.sections ?? [];
  const specialtyOptions = useMemo(() => getLeaderTaskSpecialties(data.tasks), [data.tasks]);
  const visibleSpecialtyOptions = Array.from(new Set([
    ...specialtyOptions,
    ...(mode === "edit" && row?.task.nhom ? [row.task.nhom] : [])
  ])).sort((left, right) => left.localeCompare(right, "vi"));

  const assignee = useMemo(
    () => data.profiles.find((profile) => profile.username === assigneeUsername) ?? null,
    [assigneeUsername, data.profiles]
  );
  const reporter = useMemo(() => {
    const reporterId = resolveTaskReporterId(assignee?.id, data.profiles);
    return data.profiles.find((profile) => profile.id === reporterId) ?? assignee ?? null;
  }, [assignee, data.profiles]);
  const taskOrg = useMemo(
    () => inferLeaderTaskOrg(assignee, reporter, data.profiles),
    [assignee, reporter, data.profiles]
  );
  const inferredTaskSpecialty = useMemo(
    () => assignee && taskOrg
      ? inferLeaderTaskSpecialty({
        assigneeId: assignee.id,
        assigneeResourceName: assignee.resourceName,
        orgGroup: taskOrg.orgGroup,
        tasks: data.tasks
      })
      : null,
    [assignee, data.tasks, taskOrg]
  );
  const selectedTaskSpecialty = specialtyGroup || inferredTaskSpecialty || "";
  const reporterUsername = reporter?.username ?? "";
  const postCampaignAction = (payload: ApiPayload): Promise<void> =>
    postLeaderAction({
      ...payload,
      campaignId: data.selectedCampaign?.id,
      campaignVersion: data.selectedCampaign?.version
    });

  const setDefaultPeople = (): void => {
    const assignee = data.profiles.find((profile) => profile.id === row?.task.assignedTo);
    const first = members[0];
    setAssigneeUsername(assignee?.username ?? first?.username ?? "");
  };

  const open = (nextMode: OpenDialogMode): void => {
    setError("");
    setDeleteConfirmation("");
    setDefaultPeople();
    if (nextMode === "create" || nextMode === "edit") {
      if (nextMode === "create") {
        setTaskName("");
        setTagname("");
        setWo("");
        setDuration("");
        setUnit("");
        setSection("");
        setSpecialtyGroup("");
        setPriority("2");
        setProgressMode("continuous");
        setStartDate(planReportDate);
        setFinishDate(planReportDate);
      } else if (row) {
        setTaskName(row.task.taskName);
        setTagname(row.task.tagname);
        setWo(row.task.wo);
        setDuration(row.task.duration);
        setUnit(row.task.donVi);
        setSection(row.task.section);
        setSpecialtyGroup(row.task.nhom);
        setPriority(String(row.task.priority));
        setProgressMode(row.task.progressMode === "binary" ? "binary" : "continuous");
        setStartDate(row.task.startDate);
        setFinishDate(row.task.finishDate);
      }
      setLocations(getLeaderTaskLocations(data.tasks));
      void fetch("/api/tasks/leader")
        .then(async (response) => {
          const result = (await response.json()) as {
            readonly locations?: ReturnType<typeof getLeaderTaskLocations>;
            readonly error?: string;
          };
          if (!response.ok) throw new Error(result.error || "Không tải được danh sách Đơn vị và Section.");
          if (result.locations) setLocations(result.locations);
        })
        .catch((loadError: unknown) => {
          setError(loadError instanceof Error ? loadError.message : "Không tải được danh sách Đơn vị và Section.");
        });
    }
    if (nextMode === "report") {
      setReportDate(getOperationalReportDate());
      setPercent(String(row?.percent ?? 0));
      setNote("");
    }
    setMode(nextMode);
  };

  const close = (): void => {
    if (!submitting) setMode(null);
  };

  const submit = async (): Promise<void> => {
    if (!mode) return;
    let confirmProgressRegression = false;
    if (mode === "create") {
      const missingFields = getMissingLeaderTaskCreateFields({
        taskName,
        tagname,
        wo,
        donVi: unit,
        section,
        priority,
        progressMode,
        specialtyGroup: selectedTaskSpecialty,
        startDate,
        finishDate,
        assigneeUsername,
        reporterUsername
      });
      if (missingFields.length > 0) {
        setError(`Cần nhập hoặc chọn đầy đủ: ${missingFields.join(", ")}.`);
        return;
      }
      if (!taskOrg) {
        setError("Không xác định được Nhóm và Phân nhóm từ người thực hiện, người báo cáo.");
        return;
      }
      if (!selectedTaskSpecialty) {
        setError("Cần chọn Nhóm chuyên môn.");
        return;
      }
    } else if (mode === "edit") {
      const missingFields = getMissingLeaderTaskEditFields({
        taskName,
        tagname,
        wo,
        donVi: unit,
        section,
        priority,
        progressMode,
        specialtyGroup: selectedTaskSpecialty,
        startDate,
        finishDate
      });
      if (missingFields.length > 0) {
        setError(`Cần nhập hoặc chọn đầy đủ: ${missingFields.join(", ")}.`);
        return;
      }
    }
    if (mode === "report" && row && Number(percent) < row.percent) {
      confirmProgressRegression = window.confirm(
        `Tiến độ hiện tại là ${row.percent}%. Bạn có chắc muốn giảm xuống ${Number(percent)}%?`
      );
      if (!confirmProgressRegression) return;
    }
    setSubmitting(true);
    setError("");
    try {
      if (mode === "create") {
        await postCampaignAction({
          action: "create",
          assigneeUsername,
          reporterUsername,
          task: {
            taskName,
            tagname,
            wo,
            duration,
            donVi: unit,
            section,
            priority: Number(priority),
            progressMode,
            specialtyGroup: selectedTaskSpecialty,
            startDate,
            finishDate
          }
        });
      } else if (mode === "edit" && row) {
        await postCampaignAction({
          action: "edit",
          taskId: row.task.id,
          task: {
            taskName,
            tagname,
            wo,
            duration,
            donVi: unit,
            section,
            priority: Number(priority),
            progressMode,
            specialtyGroup: selectedTaskSpecialty,
            startDate,
            finishDate
          }
        });
      } else if (mode === "reassign" && row) {
        await postCampaignAction({
          action: "reassign",
          taskId: row.task.id,
          assigneeUsername,
          reporterUsername
        });
      } else if (mode === "cancel" && row) {
        await postCampaignAction({
          action: "cancel",
          taskId: row.task.id,
          cancelReason
        });
      } else if (mode === "report" && row) {
        await postCampaignAction({
          action: "updateReport",
          taskId: row.task.id,
          reporterUsername,
          reportDate,
          percent: Number(percent),
          note,
          confirmProgressRegression
        });
      } else if (mode === "delete" && row) {
        await deleteTask(row.task.id, deleteConfirmation, data.selectedCampaign?.id, data.selectedCampaign?.version);
      }
      await onChanged();
      setMode(null);
      setCancelReason("");
      if (mode === "create") {
        setTaskName("");
        setTagname("");
        setWo("");
        setDuration("");
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Thao tác thất bại.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {showCreate ? (
        <Button onClick={() => open("create")} size="sm">
          + Task phát sinh
        </Button>
      ) : (
        <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-3">
          {canDelete ? (
            <Button
              className="col-span-2"
              disabled={!row}
              onClick={() => open("edit")}
              size="sm"
              variant="secondary"
            >
              Sửa hạng mục
            </Button>
          ) : null}
          <Button
            disabled={!row || row.task.isCancelled}
            onClick={() => open("reassign")}
            size="sm"
            variant="secondary"
          >
            Phân công
          </Button>
          <Button
            disabled={!row || row.task.isCancelled}
            onClick={() => open("report")}
            size="sm"
            variant="secondary"
          >
            Báo cáo thay
          </Button>
          <Button
            className="col-span-2"
            disabled={!row || row.task.isCancelled}
            onClick={() => open("cancel")}
            size="sm"
            variant="danger"
          >
            Hủy task
          </Button>
          {canDelete ? (
            <Button
              className="col-span-2"
              disabled={!row}
              onClick={() => open("delete")}
              size="sm"
              variant="danger"
            >
              Xóa vĩnh viễn
            </Button>
          ) : null}
        </div>
      )}

      {mode ? (
        <Dialog
          description={getDescription(mode, row)}
          eyebrow={mode === "delete" || mode === "edit" ? "Quyền admin vinhlpp" : "Quyền nhóm trưởng"}
          eyebrowTone={mode === "cancel" || mode === "delete" ? "danger" : "primary"}
          onClose={close}
          title={getTitle(mode)}
        >
          <form
            className="mt-5 grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            {error ? <Alert tone="danger">{error}</Alert> : null}
            {mode === "create" || mode === "edit" ? (
              <>
                <p className="text-sm font-semibold text-[var(--text-muted)]">
                  {mode === "create"
                    ? "Các trường có dấu * là bắt buộc. Nhóm và Phân nhóm được xác định tự động; Nhóm chuyên môn được gợi ý theo người thực hiện."
                    : "Sửa dữ liệu nghiệp vụ của hạng mục. Người thực hiện, người báo cáo, Nhóm và Phân nhóm được quản lý tại chức năng Phân công."}
                </p>
                <Field label="Tên công việc *">
                  <Input required onChange={(event) => setTaskName(event.target.value)} value={taskName} />
                </Field>
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Tagname (không bắt buộc)">
                    <Input onChange={(event) => setTagname(event.target.value)} value={tagname} />
                  </Field>
                  <Field label="WorkOrder *">
                    <Input required onChange={(event) => setWo(event.target.value)} value={wo} />
                  </Field>
                  <Field label="Đơn vị chủ quản *">
                    <Select required onChange={(event) => {
                      setUnit(event.target.value);
                      setSection("");
                    }} value={unit}>
                      <option disabled value="">Chọn đơn vị</option>
                      {locations.map((location) => (
                        <option key={location.unit} value={location.unit}>{location.unit}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Section *">
                    <Select disabled={!unit} required onChange={(event) => setSection(event.target.value)} value={section}>
                      <option disabled value="">Chọn Section</option>
                      {sections.map((item) => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Thời lượng">
                    <Input onChange={(event) => setDuration(event.target.value)} value={duration} />
                  </Field>
                  <Field label="Ngày bắt đầu *">
                    <Input required onChange={(event) => setStartDate(event.target.value)} type="date" value={startDate} />
                  </Field>
                  <Field label="Ngày kết thúc *">
                    <Input required onChange={(event) => setFinishDate(event.target.value)} type="date" value={finishDate} />
                  </Field>
                  <Field label="Mức ưu tiên *">
                    <Select required onChange={(event) => setPriority(event.target.value)} value={priority}>
                      <option value="1">P1</option>
                      <option value="2">P2</option>
                      <option value="3">P3</option>
                    </Select>
                  </Field>
                  <Field label="Chế độ tiến độ *">
                    <Select
                      required
                      onChange={(event) =>
                        setProgressMode(event.target.value as "continuous" | "binary")
                      }
                      value={progressMode}
                    >
                      <option value="continuous">0–100%</option>
                      <option value="binary">Chỉ 0% hoặc 100%</option>
                    </Select>
                  </Field>
                  <Field label="Nhóm chuyên môn *" hint={mode === "create" ? "Được gợi ý theo WO kế hoạch của người thực hiện; có thể chọn lại." : undefined}>
                    <Select
                      required
                      onChange={(event) => setSpecialtyGroup(event.target.value)}
                      value={selectedTaskSpecialty}
                    >
                      <option disabled value="">Chọn Nhóm chuyên môn</option>
                      {visibleSpecialtyOptions.map((specialty) => (
                        <option key={specialty} value={specialty}>{specialty}</option>
                      ))}
                    </Select>
                  </Field>
                </div>
              </>
            ) : null}

            {mode === "create" || mode === "reassign" ? (
              <div className="grid gap-3">
                <MemberField
                  label={mode === "create" ? "Người thực hiện *" : "Người thực hiện"}
                  members={members}
                  onChange={(value) => {
                    setAssigneeUsername(value);
                    setSpecialtyGroup("");
                  }}
                  required
                  value={assigneeUsername}
                />
                <ReadonlyMemberField label="Người báo cáo (tự động)" member={reporter} />
              </div>
            ) : null}

            {mode === "create" ? (
              <div className="grid gap-3 md:grid-cols-2">
                <ReadonlyTextField label="Nhóm (đội trưởng quản lý)" value={taskOrg?.orgGroup ?? "Chưa xác định"} />
                <ReadonlyTextField
                  label="Phân nhóm (tự động)"
                  value={taskOrg?.subgroup
                    ? formatSubgroupLabel(taskOrg.orgGroup, taskOrg.subgroup, data.profiles)
                    : assignee?.orgRole === "nhomTruong"
                      ? `Nhóm trưởng: ${assignee.fullName}`
                      : "Chưa có phân nhóm"}
                />
              </div>
            ) : null}

            {mode === "report" ? (
              <>
                <ReadonlyMemberField label="Ghi nhận báo cáo cho" member={reporter} />
                <div className="grid gap-3 md:grid-cols-2">
                  <Field
                    hint="Trước 14:00 tính cho hôm nay; từ 14:00 tính cho ngày kế tiếp."
                    label="Ngày báo cáo (tự động)"
                  >
                    <Input readOnly type="date" value={reportDate} />
                  </Field>
                  <Field label="Tiến độ (%)" hint="Nhập số nguyên từ 0 đến 100.">
                    {row?.task.progressMode === "binary" ? (
                      <Select
                        onChange={(event) => setPercent(event.target.value)}
                        value={percent === "100" ? "100" : "0"}
                      >
                        <option value="0">0%</option>
                        <option value="100">100%</option>
                      </Select>
                    ) : (
                      <Input max={100} min={0} onChange={(event) => setPercent(event.target.value)} type="number" value={percent} />
                    )}
                  </Field>
                </div>
                <Field label="Ghi chú lần cập nhật này">
                  <Textarea onChange={(event) => setNote(event.target.value)} value={note} />
                </Field>
                <Alert tone="info">
                  Người báo cáo được xác định tự động theo cơ cấu phân nhóm; người thao tác vẫn được lưu riêng để truy vết.
                </Alert>
              </>
            ) : null}

            {mode === "cancel" ? (
              <Field label="Lý do hủy">
                <Textarea onChange={(event) => setCancelReason(event.target.value)} value={cancelReason} />
              </Field>
            ) : null}

            {mode === "delete" && row ? (
              <>
                <Alert tone="danger">
                  Xóa sẽ loại bỏ vĩnh viễn WO, toàn bộ báo cáo tiến độ, lịch sử thao tác và báo sai dữ liệu liên quan. Bất thường đã ghi nhận vẫn được giữ nhưng sẽ không còn liên kết với WO này.
                </Alert>
                <Field
                  hint={`Nhập chính xác “${row.task.wo || row.task.id}” để xác nhận.`}
                  label="Xác nhận mã WO"
                >
                  <Input
                    autoComplete="off"
                    onChange={(event) => setDeleteConfirmation(event.target.value)}
                    value={deleteConfirmation}
                  />
                </Field>
              </>
            ) : null}

            <div className="flex flex-col-reverse gap-2 border-t border-[var(--border)] pt-4 md:flex-row md:justify-end">
              <Button disabled={submitting} onClick={close} variant="ghost">Đóng</Button>
              <Button
                disabled={
                  submitting ||
                  ((mode === "create" || mode === "reassign" || mode === "report") && members.length === 0) ||
                  (mode === "delete" && deleteConfirmation.trim() !== (row?.task.wo || row?.task.id))
                }
                type="submit"
                variant={mode === "cancel" || mode === "delete" ? "danger" : "primary"}
              >
                {submitting ? "Đang lưu..." : getSubmitLabel(mode)}
              </Button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </>
  );
};

const MemberField = ({ label, members, onChange, required, value }: {
  readonly label: string;
  readonly members: readonly Profile[];
  readonly onChange: (value: string) => void;
  readonly required?: boolean;
  readonly value: string;
}): React.ReactElement => (
  <Field label={label}>
    <Select required={required} onChange={(event) => onChange(event.target.value)} value={value}>
      {members.map((member) => (
        <option key={member.id} value={member.username}>
          {member.fullName} · {getMemberOrgLabel(member, members)}
        </option>
      ))}
    </Select>
  </Field>
);

const getMemberOrgLabel = (member: Profile, profiles: readonly Profile[]): string => {
  const subgroup = getOrgTaskSubgroup(member.username, member.subgroup);
  return subgroup
    ? formatSubgroupLabel(member.orgGroup, subgroup, profiles)
    : member.orgGroup;
};

const ReadonlyTextField = ({ label, value }: {
  readonly label: string;
  readonly value: string;
}): React.ReactElement => (
  <Field label={label}>
    <div className="v10-subcard flex min-h-10 items-center bg-[var(--v10-emerald-soft)]/35 px-3.5 py-2 text-[13.5px] font-semibold text-[var(--foreground)] [overflow-wrap:anywhere]">
      {value}
    </div>
  </Field>
);

const ReadonlyMemberField = ({ label, member }: {
  readonly label: string;
  readonly member: Profile | null;
}): React.ReactElement => (
  <ReadonlyTextField
    label={label}
    value={member ? `${member.fullName} · ${member.orgTitle}` : "Chưa xác định"}
  />
);

const getTitle = (mode: OpenDialogMode): string => {
  if (mode === "create") return "Tạo task phát sinh";
  if (mode === "edit") return "Sửa dữ liệu hạng mục";
  if (mode === "reassign") return "Thay người phụ trách";
  if (mode === "report") return "Cập nhật báo cáo thay";
  if (mode === "delete") return "Xóa vĩnh viễn hạng mục";
  return "Hủy task";
};

const getDescription = (mode: OpenDialogMode, row: TaskRow | null): string => {
  if (mode === "create") return "Task mới được đánh dấu là phát sinh và chỉ giao trong phạm vi nhóm phụ trách.";
  if (mode === "edit") return `${row?.task.tagname || "Hạng mục"} · WO ${row?.task.wo || "N/A"} · thay đổi được lưu lịch sử`;
  if (mode === "delete") return `${row?.task.tagname || "Hạng mục"} · WO ${row?.task.wo || "N/A"} · thao tác không thể hoàn tác`;
  return `${row?.task.tagname || "Task"} · WO ${row?.task.wo || "N/A"}`;
};

const getSubmitLabel = (mode: OpenDialogMode): string => {
  if (mode === "create") return "Tạo và giao task";
  if (mode === "edit") return "Lưu thay đổi";
  if (mode === "reassign") return "Lưu phân công";
  if (mode === "report") return "Lưu báo cáo";
  if (mode === "delete") return "Xóa vĩnh viễn";
  return "Xác nhận hủy";
};
