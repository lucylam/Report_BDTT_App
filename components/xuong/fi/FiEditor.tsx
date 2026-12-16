import { useEffect, useId, useRef, useState } from "react";
import { Alert, Badge, Button, Field, Icon, Input, Textarea } from "@/components/ui";
import { fiPlanDate, fiPlanDone, formatFiPlan } from "@/lib/xuong/fi/writePlan";
import { getXuongToday } from "@/lib/xuong/permissions";
import { checkFiDocument, FI_DOC_ACCEPT, FI_IMAGE_ACCEPT, uploadFiDocuments, uploadFiImages } from "./image";
import { fileSizeLabel, fiRequest, jsonBody, units, type FiDetail } from "./model";

const MAX_NEW_IMAGES = 10;

export function FiEditor({
  item,
  period,
  authors,
  employeeId,
  onSaved,
  onCancel
}: {
  authors?: { id: string; full_name: string; org_unit_id: string }[];
  employeeId?: string;
  item?: FiDetail["item"];
  period: string;
  onSaved: (id: string) => void;
  onCancel: () => void;
}) {
  const today = getXuongToday();
  const listId = useId();
  const contentId = useId();
  const initialPlan = { done: item ? fiPlanDone(item.completion_plan) : false, date: item ? fiPlanDate(item.completion_plan) : null };
  const [finished, setFinished] = useState(initialPlan.done);
  const [planDate, setPlanDate] = useState(initialPlan.date ?? "");
  // Trùng tên thì thêm đội/tổ để phân biệt.
  const authorOptions = (authors ?? []).map((a, _, all) => ({
    ...a,
    label:
      all.filter((b) => b.full_name === a.full_name).length > 1
        ? `${a.full_name} (${units[a.org_unit_id] ?? a.org_unit_id})`
        : a.full_name
  }));
  const [authorText, setAuthorText] = useState(
    authorOptions.find((a) => a.id === employeeId)?.label ?? ""
  );
  const author = authorOptions.find((a) => a.label === authorText.trim());
  const proxy = Boolean(author && employeeId && author.id !== employeeId);
  const insertTemplate = () => {
    const box = document.getElementById(contentId) as HTMLTextAreaElement | null;
    if (!box) return;
    const template = "Hiện trạng:\n\nGiải pháp:\n\nHiệu quả dự kiến (giá trị làm lợi):\n";
    box.value = box.value.trim() ? box.value.trimEnd() + "\n\n" + template : template;
    box.focus();
  };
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
          if (authors && !author) throw new Error("Chọn tác giả trong danh sách gợi ý.");
          if (!planDate) throw new Error("Chọn ngày hoàn thành.");
          if (finished && planDate > today) throw new Error("Ngày hoàn thành không được sau hôm nay.");
          const init = jsonBody(item ? "PATCH" : "POST", {
            ...(item ? {} : { author_employee_id: author?.id ?? employeeId }),
            title: fields.get("title"),
            content_description: fields.get("content_description"),
            completion_plan: formatFiPlan(finished, planDate),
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
        <div className="fi-form-box grid gap-3 sm:grid-cols-[1fr_auto]">
          <Field
            label="Tác giả"
            hint={
              proxy
                ? `Đăng ký hộ: phiếu ghi người tạo là anh/chị, tác giả là ${author?.full_name}.`
                : "Mặc định là anh/chị. Gõ tên để đăng ký hộ đồng nghiệp."
            }
          >
            <Input
              list={listId}
              required
              autoComplete="off"
              value={authorText}
              placeholder="Gõ tên tác giả"
              onChange={(e) => setAuthorText(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
            />
            <datalist id={listId}>
              {authorOptions.map((a) => (
                <option key={a.id} value={a.label} />
              ))}
            </datalist>
          </Field>
          <div className="grid content-start gap-1.5">
            <span className="text-[0.8125rem] font-medium text-[var(--text-muted)]">Đội/tổ tác giả</span>
            <span className="fi-team" aria-live="polite">
              {author ? (units[author.org_unit_id] ?? author.org_unit_id) : "—"}
              {proxy && <Badge tone="warning">Đăng ký hộ</Badge>}
            </span>
          </div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
        <Field label="Tên SK-CTKT">
          <Input
            name="title"
            required
            maxLength={300}
            placeholder="Ví dụ: Cải tiến quy trình kiểm tra thiết bị"
            defaultValue={item?.title}
          />
        </Field>
        <Field label="Tháng đăng ký">
          <Input name="period" type="month" required defaultValue={period} readOnly={Boolean(item)} />
        </Field>
      </div>
      <div className="grid gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={contentId} className="text-[0.8125rem] font-medium text-[var(--text-muted)]">
            Nội dung đăng ký
          </label>
          <button type="button" className="fi-chip focus-ring" onClick={insertTemplate}>
            Chèn mẫu gợi ý
          </button>
        </div>
        <Textarea
          id={contentId}
          name="content_description"
          required
          rows={7}
          placeholder="Mô tả hiện trạng, giải pháp và hiệu quả dự kiến…"
          defaultValue={item?.content_description}
        />
      </div>
      <div className="fi-form-box grid gap-3 sm:grid-cols-[1fr_12rem] sm:items-end">
        <div className="grid gap-1.5">
          <span className="text-[0.8125rem] font-medium text-[var(--text-muted)]">Tiến độ thực hiện</span>
          <div className="fi-segment" role="group" aria-label="Tiến độ thực hiện">
            <button type="button" aria-pressed={!finished} onClick={() => setFinished(false)}>
              Đang thực hiện
            </button>
            <button type="button" aria-pressed={finished} onClick={() => setFinished(true)}>
              Đã hoàn thành
            </button>
          </div>
        </div>
        <Field label={finished ? "Ngày hoàn thành" : "Ngày dự kiến hoàn thành"}>
          <Input
            type="date"
            required
            value={planDate}
            max={finished ? today : undefined}
            min={finished || item ? undefined : today}
            onChange={(e) => setPlanDate(e.target.value)}
          />
        </Field>
      </div>
      {item && !initialPlan.date && item.completion_plan && (
        <p className="fi-sub !mt-0">Kế hoạch cũ: {item.completion_plan}</p>
      )}
      {!item && (
        <div className="grid gap-1.5">
          <span className="text-[0.8125rem] font-medium text-[var(--text-muted)]">Ảnh minh chứng</span>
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
          <p className="text-[0.75rem] text-[var(--text-soft)]">
            Tối đa {MAX_NEW_IMAGES} ảnh. Ảnh tự thu nhỏ về cạnh dài 1600 px trước khi tải lên.
          </p>
        </div>
      )}
      {!item && (
        <div className="grid gap-1.5">
          <span className="text-[0.8125rem] font-medium text-[var(--text-muted)]">Tài liệu đính kèm</span>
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
        <p role="status" className="text-[0.8125rem] text-[var(--text-muted)]">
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
