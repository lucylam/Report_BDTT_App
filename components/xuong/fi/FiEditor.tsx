import { useRef, useState } from "react";
import { Button } from "@/components/ui";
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
      className="fi-form"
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
        <label>
          Tác giả
          <select name="author" defaultValue={employeeId}>
            {authors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.full_name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Tên sáng kiến
        <input name="title" required maxLength={300} defaultValue={item?.title} />
      </label>
      <label>
        Nội dung cải tiến
        <textarea name="content_description" required rows={4} defaultValue={item?.content_description} />
      </label>
      <label>
        Kế hoạch hoàn thành
        <textarea
          name="completion_plan"
          required
          rows={2}
          placeholder="Dự kiến hoàn thành ngày dd/mm/yyyy"
          defaultValue={item?.completion_plan}
        />
      </label>
      <label>
        Tháng đăng ký
        <input name="period" type="month" required defaultValue={period} readOnly={Boolean(item)} />
      </label>
      {error && (
        <div className="fi-error" role="alert">
          {error}
        </div>
      )}
      <div className="fi-controls">
        <Button disabled={busy} type="submit">
          {busy ? "Đang lưu…" : item ? "Lưu thay đổi" : "Lưu bản nháp"}
        </Button>
        <Button disabled={busy} variant="secondary" onClick={onCancel}>
          Quay lại
        </Button>
      </div>
    </form>
  );
}
