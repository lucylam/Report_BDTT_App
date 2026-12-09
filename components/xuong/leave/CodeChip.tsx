import { memo } from "react";
import { leaveBaseCode } from "@/lib/xuong/leave/codes";
import type { LeaveCode } from "@/lib/xuong/leave/types";
import styles from "./leave.module.css";

const STYLE_CLASS: Readonly<Record<string, string>> = {
  b: styles["c-b"],
  vp: styles["c-vp"],
  dt: styles["c-dt"],
  ct: styles["c-ct"],
  o: styles["c-o"],
  n: styles["c-n"],
  d: styles["c-d"],
  r: styles["c-r"],
  k: styles["c-k"]
};

export const codeChipClass = (cell: string, codes: ReadonlyMap<string, LeaveCode>): string => {
  const base = leaveBaseCode(cell) ?? "";
  const style = codes.get(base)?.legendStyle ?? "k";
  return `${styles.chip} ${STYLE_CLASS[style] ?? styles["c-k"]}${base !== cell ? ` ${styles.chipCompound}` : ""}`;
};

/** Mã ô có màu như phụ lục (chữ tối, nền nhạt cố định). */
export const CodeChip = memo(function CodeChip({
  code,
  codes,
  title
}: {
  readonly code: string;
  readonly codes: ReadonlyMap<string, LeaveCode>;
  readonly title?: string;
}): React.ReactElement | null {
  if (!code) return null;
  return (
    <span className={codeChipClass(code, codes)} title={title ?? (leaveBaseCode(code) !== code ? code : undefined)}>
      {code}
    </span>
  );
});
