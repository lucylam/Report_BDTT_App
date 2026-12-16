import { useEffect, useRef, useState } from "react";
import { Alert, Button, Field, Icon, Input, Select, Textarea } from "@/components/ui";
import { checkFiDocument, FI_DOC_ACCEPT, FI_IMAGE_ACCEPT, uploadFiDocuments, uploadFiImages } from "./image";
import { fileSizeLabel, fiRequest, jsonBody, type FiDetail } from "./model";

const MAX_NEW_IMAGES = 10;

export function FiEditor({
  item,
  period,
  authors,
  employeeId,
  onSaved,
  onCancel
}: {
  authors?: { id: string; full_name: string }[];
  employeeId?: string;
  item?: FiDetail["item"];
  period: string;
  onSaved: (id: string) => void;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const [images, setImages] = useState<{ file: File; url: string }[]>([]);
  const requestKey = useRef("");
  // Lưu dở (đã tạo, ảnh lỗi giữa chừng): bấm lại chỉ tải phần còn thiếu.
  const created = useRef<{ id: string; revision: number; uploaded: number; docs: number } | null>(null);
  const [uploaded, setUploaded] = useState(0);
  const [docs, setDocs] = useState<File[]>([]);
  const [docsUploaded, setDocsUploaded] = useState(0);
  const imagesRef = useRef(images);
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);
  useEffect(() => () => imagesRef.current.forEach((img) => URL.revokeObjectURL(img.url)), []);
  return (
    <form
      className="mt-4 grid gap-3.5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const submitNow =
          (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "submit" && !item;
        setBusy(true);
        setError("");
        const fields = new FormData(e.currentTarget);
        const [registration_year, registration_month] = String(fields.get("period")).split("-").map(Number);
        try {
          const path = item ? `/items/${encodeURIComponent(item.id)}` : "/items";
          const init = jsonBody(item ? "PATCH" : "POST", {
            author_employee_id: fields.get("author") || employeeId,
            title: fields.get("title"),
            content_description: fields.get("content_description"),
            completion_plan: fields.get("completion_plan"),
            registration_year,
            registration_month,
            ...(item ? { revision: item.revision } : {})
          });
          if (!item) {
            requestKey.current ||= crypto.randomUUID();
            init.headers = { ...init.headers, "Idempotency-Key": requestKey.current };
          }
          if (item) {
            await fiRequest<{ id: string }>(path, init);
            onSaved(item.id);
            return;
          }
          if (!created.current) {
            setProgress("Đang lưu sáng kiến…");
            const result = await fiRequest<{ id: string; revision: number }>(path, init);
            created.current = { id: result.id, revision: result.revision, uploaded: 0, docs: 0 };
          }
          const done = created.current;
          const rest = images.slice(done.uploaded);
          for (const img of rest) {
            setProgress(`Đang tải ảnh ${done.uploaded + 1}/${images.length}…`);
            done.revision = await uploadFiImages(done.id, [img.file], "registration", done.revision);
            done.uploaded += 1;
            setUploaded(done.uploaded);
          }
          for (const doc of docs.slice(done.docs)) {
            setProgress(`Đang tải tài liệu ${done.docs + 1}/${docs.length}…`);
            done.revision = await uploadFiDocuments(done.id, [doc], done.revision);
            done.docs += 1;
            setDocsUploaded(done.docs);
          }
          if (submitNow) {
            setProgress("Đang gửi xét duyệt…");
            await fiRequest(
              `/items/${encodeURIComponent(done.id)}/actions`,
              jsonBody("POST", { action: "submit", revision: done.revision, reason: "" })
            );
          }
          onSaved(done.id);
        } catch (err) {
          setError(
            (err instanceof Error ? err.message : "Chưa lưu được sáng kiến.") +
              (created.current ? " Sáng kiến đã lưu nháp, bấm lưu lại để tải tiếp phần còn thiếu." : "")
          );
        } finally {
          setBusy(false);
          setProgress("");
        }
      }}
    >
      {authors && (
        <Field label="Tác giả">
          <Select name="author" defaultValue={employeeId}>
            {authors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.full_name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Tên sáng kiến">
        <Input name="title" required maxLength={300} defaultValue={item?.title} />
      </Field>
      <Field label="Nội dung cải tiến" hint="Hiện trạng, giải pháp, giá trị làm lợi.">
        <Textarea name="content_description" required rows={6} defaultValue={item?.content_description} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
        <Field label="Kế hoạch hoàn thành">
          <Input
            name="completion_plan"
            required
            placeholder="Dự kiến hoàn thành ngày dd/mm/yyyy"
            defaultValue={item?.completion_plan}
          />
        </Field>
        <Field label="Tháng đăng ký">
          <Input name="period" type="month" required defaultValue={period} readOnly={Boolean(item)} />
        </Field>
      </div>
      {!item && (
        <div className="grid gap-1.5">
          <span className="text-[13px] font-medium text-[var(--text-muted)]">Ảnh minh chứng</span>
          <ul className="fi-gallery">
            {images.map((img, i) => (
              <li key={img.url}>
                {/* Ảnh xem trước cục bộ (blob:), không qua bộ tối ưu ảnh của Next. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt={img.file.name} />
                <button
                  type="button"
                  className="fi-gallery-del focus-ring"
                  aria-label={`Bỏ ảnh ${img.file.name}`}
                  disabled={busy || uploaded > i}
                  onClick={() => {
                    URL.revokeObjectURL(img.url);
                    setImages(images.filter((_, j) => j !== i));
                  }}
                >
                  <Icon className="h-3.5 w-3.5" name="close" strokeWidth={2.2} />
                </button>
              </li>
            ))}
            {images.length < MAX_NEW_IMAGES && (
              <li className="fi-gallery-add">
                <label className="focus-within:ring-2">
                  <Icon className="h-5 w-5" name="camera" />
                  <span>Thêm ảnh</span>
                  <input
                    aria-label="Thêm ảnh minh chứng"
                    className="sr-only"
                    type="file"
                    multiple
                    accept={FI_IMAGE_ACCEPT}
                    disabled={busy}
                    onChange={(e) => {
                      const picked = Array.from(e.target.files ?? []).slice(0, MAX_NEW_IMAGES - images.length);
                      setImages([...images, ...picked.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
                      e.target.value = "";
                    }}
                  />
                </label>
              </li>
            )}
          </ul>
          <p className="text-[12px] text-[var(--text-soft)]">
            Tối đa {MAX_NEW_IMAGES} ảnh. Ảnh tự thu nhỏ về cạnh dài 1600 px trước khi tải lên.
          </p>
        </div>
      )}
      {!item && (
        <div className="grid gap-1.5">
          <span className="text-[13px] font-medium text-[var(--text-muted)]">Tài liệu đính kèm</span>
          {docs.length > 0 && (
            <ul className="fi-docs">
              {docs.map((doc, i) => (
                <li key={doc.name + i}>
                  <span className="fi-doc-ext">{doc.name.split(".").pop()?.toUpperCase()}</span>
                  <span className="fi-doc-name">{doc.name}</span>
                  <span className="fi-sub">{fileSizeLabel(doc.size)}</span>
                  <button
                    type="button"
                    className="fi-doc-del focus-ring"
                    aria-label={`Bỏ tài liệu ${doc.name}`}
                    disabled={busy || docsUploaded > i}
                    onClick={() => setDocs(docs.filter((_, j) => j !== i))}
                  >
                    <Icon className="h-3.5 w-3.5" name="close" strokeWidth={2.2} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <label className="fi-doc-add focus-within:ring-2">
            <Icon className="h-4 w-4" name="upload" />
            <span>Thêm tài liệu</span>
            <span className="fi-sub !mt-0">PDF, Word, Excel, PowerPoint · tối đa 10 MB/tệp</span>
            <input
              aria-label="Thêm tài liệu đính kèm"
              className="sr-only"
              type="file"
              multiple
              accept={FI_DOC_ACCEPT}
              disabled={busy}
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                const bad = picked.map(checkFiDocument).find(Boolean);
                setError(bad ?? "");
                setDocs([...docs, ...picked.filter((f) => !checkFiDocument(f))]);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      )}
      {progress && (
        <p role="status" className="text-[13px] text-[var(--text-muted)]">
          {progress}
        </p>
      )}
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex flex-wrap justify-end gap-2 pt-1">
        <Button disabled={busy} variant="secondary" onClick={onCancel}>
          {item ? "Quay lại" : "Hủy"}
        </Button>
        {item ? (
          <Button disabled={busy} type="submit">
            {busy ? "Đang lưu…" : "Lưu thay đổi"}
          </Button>
        ) : (
          <>
            <Button disabled={busy} type="submit" variant="secondary" value="draft">
              Lưu bản nháp
            </Button>
            <Button disabled={busy} type="submit" value="submit">
              Lưu và gửi xét duyệt
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
