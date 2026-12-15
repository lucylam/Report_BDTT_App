"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { PhotoLightbox, type LightboxPhoto } from "@/components/PhotoLightbox";
import { Badge, Widget, WidgetHeader } from "@/components/ui";
import {
  getProgressLabel,
  getStatusLabel,
  getStatusTone,
  type TaskRow
} from "@/components/admin/tasks/taskTableModel";
import { getProgressPhotoPaths, resolvePhotoPreviewUrl } from "@/lib/photo";
import { LeaderTaskManager } from "@/components/admin/tasks/LeaderTaskManager";
import { TaskReportTimeline } from "@/components/tasks/TaskReportTimeline";
import { formatSubgroupLabel, getOrgTaskSubgroup } from "@/lib/organization";
import type { AppData } from "@/types/domain";

interface TaskDetailPanelProps {
  readonly row: TaskRow | null;
  readonly data: AppData;
  readonly canManage: boolean;
  readonly canDelete: boolean;
  readonly canDownloadPhotos: boolean;
  readonly onDataChanged: () => Promise<void>;
}

export const TaskDetailPanel = ({
  row,
  data,
  canManage,
  canDelete,
  canDownloadPhotos,
  onDataChanged
}: TaskDetailPanelProps): React.ReactElement => {
  const [photoPreviews, setPhotoPreviews] = useState<
    readonly { readonly source: string; readonly url: string }[]
  >([]);
  const [previewPhoto, setPreviewPhoto] = useState<LightboxPhoto | null>(null);
  const photoPaths = useMemo(
    () => getProgressPhotoPaths(row?.progress),
    [row?.progress]
  );
  const visiblePhotoPreviews = photoPreviews.filter((preview) =>
    photoPaths.includes(preview.source)
  );

  useEffect(() => {
    let cancelled = false;
    if (photoPaths.length === 0) return;

    void Promise.all(
      photoPaths.map(async (source) => ({ source, url: await resolvePhotoPreviewUrl(source) }))
    )
      .then((previews) => {
        if (!cancelled) setPhotoPreviews(previews);
      })
      .catch((error: unknown) => {
        console.error("[TaskDetailPanel.resolvePhotoPreviewUrl]", error);
      });

    return () => {
      cancelled = true;
    };
  }, [photoPaths]);

  if (!row) {
    return (
      <Widget>
        <WidgetHeader
          icon="workorder"
          tone="info"
          subtitle="Chọn một dòng trong bảng để xem task, WO, resource, ghi chú và ảnh cập nhật."
          title="Chi tiết hạng mục"
        />
      </Widget>
    );
  }

  const { task, percent, progress, status } = row;
  const assignedProfile = data.profiles.find((profile) => profile.id === task.assignedTo);
  const reporterProfile = data.profiles.find((profile) => profile.id === task.reporterId);
  const orgProfile = assignedProfile ?? reporterProfile;
  const taskSubgroup = orgProfile
    ? getOrgTaskSubgroup(orgProfile.username, orgProfile.subgroup)
    : "";

  return (
    <Widget className="min-w-0 self-start p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[18px] font-bold leading-tight">{task.tagname}</p>
          <p className="mt-1 text-[13px] font-semibold text-[var(--primary-strong)]">
            WO {task.wo || "N/A"}
          </p>
        </div>
        <Badge solid tone={task.isCancelled ? "danger" : getStatusTone(status)}>
          {getProgressLabel(task, percent)}
        </Badge>
      </div>

      <div className="v10-subcard mt-4 p-3.5">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--text-soft)]">Hạng mục</p>
        <p className="mt-1.5 text-[14.5px] font-semibold leading-6 text-[var(--foreground)]">
          {task.taskName || "Chưa có tên hạng mục"}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <Info label="Trạng thái" value={getStatusLabel(status)} />
        <Info label="Priority" value={`P${task.priority}`} />
        <Info label="Nhóm chuyên môn" value={task.nhom || "N/A"} />
        <Info label="Nhóm" value={orgProfile?.orgGroup || "N/A"} />
        <Info
          label="Phân nhóm"
          value={taskSubgroup
            ? formatSubgroupLabel(orgProfile?.orgGroup ?? "", taskSubgroup, data.profiles)
            : "N/A"}
        />
        <Info label="Đơn vị" value={task.donVi || "N/A"} />
        <Info label="Section" value={task.section || "N/A"} />
        <Info label="Start Time" value={task.startDate || "N/A"} />
        <Info label="Finish Time" value={task.finishDate || "N/A"} />
        <Info label="Thời lượng" value={task.duration || "N/A"} />
      </div>

      <div className="v10-subcard mt-4 p-3.5">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--text-soft)]">Resource</p>
        <p className="mt-1.5 text-[13.5px] font-semibold">{task.resourceName || "N/A"}</p>
        <p className="mt-1 text-[12px] text-[var(--text-muted)]">
          Nhóm trưởng: {task.nhomTruong || "N/A"}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <Info
          label="Người thực hiện"
          value={
            assignedProfile?.fullName ||
            task.resourceName ||
            "N/A"
          }
        />
        <Info
          label="Người báo cáo"
          value={
            reporterProfile?.fullName ||
            "N/A"
          }
        />
      </div>

      {task.taskSource === "ad_hoc" ? (
        <p className="mt-4 rounded-[var(--radius-field)] bg-[var(--accent-soft)] px-4 py-3 text-xs font-semibold uppercase text-[var(--accent-strong)] ring-1 ring-[var(--border)]">
          Task phát sinh
        </p>
      ) : null}

      {task.isCancelled ? (
        <div className="mt-4 rounded-[var(--radius-field)] bg-[var(--danger-soft)] p-4 text-sm font-semibold text-[var(--danger)]">
          Lý do cancel: {task.cancelReason || "Chưa nhập lý do"}
        </div>
      ) : null}

      <TaskReportTimeline
        canDownloadPhotos={canDownloadPhotos}
        className="mt-4"
        refreshKey={progress?.submittedAt}
        taskId={task.id}
      />

      {visiblePhotoPreviews.length > 0 ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {visiblePhotoPreviews.map((photo, index) => (
            <button
              aria-label={`Mở ảnh cập nhật ${index + 1}`}
              className="focus-ring block rounded-[var(--radius-field)]"
              key={photo.source}
              onClick={() => setPreviewPhoto({
                src: photo.url,
                title: `Ảnh cập nhật ${index + 1} · ${task.tagname}`
              })}
              type="button"
            >
              <Image
                alt={`Ảnh cập nhật ${index + 1} cho ${task.tagname}`}
                className="h-36 w-full rounded-[var(--radius-field)] border border-[var(--border-strong)] object-cover"
                height={180}
                src={photo.url}
                unoptimized
                width={260}
              />
            </button>
          ))}
        </div>
      ) : null}

      {canManage ? (
        <div className="mt-3">
          <LeaderTaskManager canDelete={canDelete} data={data} onChanged={onDataChanged} row={row} />
        </div>
      ) : null}
      <PhotoLightbox
        allowDownload={canDownloadPhotos}
        key={previewPhoto?.src ?? "closed"}
        photo={previewPhoto}
        onClose={() => setPreviewPhoto(null)}
      />
    </Widget>
  );
};

const Info = ({
  label,
  value
}: {
  readonly label: string;
  readonly value: string;
}): React.ReactElement => (
  <div className="v10-subcard p-3">
    <p className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--text-soft)]">{label}</p>
    <p className="mt-1 break-words text-[13.5px] font-semibold text-[var(--foreground)] [overflow-wrap:anywhere]">
      {value}
    </p>
  </div>
);
