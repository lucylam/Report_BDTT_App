"use client";

import { Alert, Button, Dialog } from "@/components/ui";

export interface ProgressRegressionCandidate {
  readonly taskId: string;
  readonly tagname: string;
  readonly wo: string;
  readonly previousPercent: number;
  readonly nextPercent: number;
}

interface ProgressRegressionDialogProps {
  readonly candidates: readonly ProgressRegressionCandidate[];
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

export const ProgressRegressionDialog = ({
  candidates,
  onClose,
  onConfirm
}: ProgressRegressionDialogProps): React.ReactElement => (
  <Dialog
    description="Tiến độ mới thấp hơn mức đã lưu. Chỉ xác nhận khi bạn thực sự muốn sửa giảm các hạng mục này."
    eyebrow="Kiểm tra tiến độ"
    eyebrowTone="danger"
    onClose={onClose}
    title="Xác nhận điều chỉnh giảm"
  >
    <Alert className="mt-5" tone="danger">
      Thao tác này thay đổi số liệu lũy kế và có thể làm hạng mục rời trạng thái Hoàn thành.
    </Alert>
    <ul className="mt-4 max-h-[45dvh] space-y-2 overflow-y-auto">
      {candidates.map((candidate) => (
        <li
          className="rounded-[var(--radius-field)] border border-[var(--danger)] bg-[var(--danger-soft)] p-3"
          key={candidate.taskId}
        >
          <p className="break-words font-mono text-sm font-semibold text-[var(--foreground)]">
            {candidate.tagname || "N/A"} · WO {candidate.wo || "N/A"}
          </p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--danger-strong)]">
            {candidate.previousPercent}% → {candidate.nextPercent}%
          </p>
        </li>
      ))}
    </ul>
    <div className="mt-5 grid gap-2 md:grid-cols-2">
      <Button onClick={onClose} variant="secondary">
        Quay lại kiểm tra
      </Button>
      <Button onClick={onConfirm} variant="danger">
        Xác nhận giảm và cập nhật
      </Button>
    </div>
  </Dialog>
);
