"use client";

import { useRef, useState } from "react";
import { Alert, Button } from "@/components/ui";
import { isProjectJpeg, isProjectPhotoUrl } from "@/lib/xuong/weekly/photo";
import { reportPng } from "@/lib/xuong/weekly/reportPng";
import type { WeeklyXuongResponse } from "@/lib/xuong/weekly/view";
import { DirectorSheet, REPORT_WIDTH } from "./DirectorSheet";
import s from "./weekly.module.css";

export function DirectorReport({ data }: { data: WeeklyXuongResponse }) {
  const host = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [error, setError] = useState("");
  const invalid = data.view.toXuong.find(p => p.photoLink && !isProjectJpeg(p.photoLink) && !isProjectPhotoUrl(p.photoLink));
  const download = async () => {
    const svg = host.current?.querySelector("svg");
    if (!svg || busy) return;
    setBusy(true);
    setError("");
    try {
      const blob = await reportPng(svg);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Bao-cao-tuan-Xuong-DK-${data.week}.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa tạo được ảnh, hãy thử lại.");
    } finally {
      setBusy(false);
    }
  };
  return <>
    <div className="v10-toolbar justify-between print:hidden">
      <span className="text-sm text-[var(--text-muted)]">PNG · Rộng {REPORT_WIDTH * 2} px · Chiều dài theo nội dung</span>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => setZoom(!zoom)}>{zoom ? "Vừa màn hình" : "Phóng to"}</Button>
        <Button size="sm" disabled={busy || !!invalid || !data.view.counted.length} onClick={() => void download()}>
          {busy ? "Đang tạo ảnh…" : "Xuất ảnh PNG"}
        </Button>
      </div>
    </div>
    {!data.view.counted.length && <Alert tone="warning">Chưa có đội gửi báo cáo tuần này. Chọn tuần có dữ liệu để xuất ảnh.</Alert>}
    {invalid && <Alert tone="danger">Ảnh không hợp lệ ở “{invalid.title}”. Hãy cập nhật ảnh trong mục 7.</Alert>}
    {error && <Alert tone="danger">{error}</Alert>}
    <div className={s.sheetScroll} ref={host} data-zoom={zoom}>
      <DirectorSheet data={data}/>
    </div>
  </>;
}
