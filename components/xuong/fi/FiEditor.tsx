import { useRef, useState } from "react";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { fiRequest, jsonBody, type FiDetail } from "./model";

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
  const requestKey = useRef("");
  return (
    <form
      className="mt-4 grid gap-3.5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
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
          const result = await fiRequest<{ id: string }>(path, init);
          onSaved(item?.id ?? result.id);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Chưa lưu được sáng kiến.");
        } finally {
          setBusy(false);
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
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex flex-wrap justify-end gap-2 pt-1">
        <Button disabled={busy} variant="secondary" onClick={onCancel}>
          {item ? "Quay lại" : "Hủy"}
        </Button>
        <Button disabled={busy} type="submit">
          {busy ? "Đang lưu…" : item ? "Lưu thay đổi" : "Lưu bản nháp"}
        </Button>
      </div>
    </form>
  );
}
