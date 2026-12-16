import { useEffect, useRef, useState, type FormEvent } from "react";
import { Badge, Button, Dialog } from "@/components/ui";
import { canDeleteFiImage, fiAllowedActions } from "@/lib/xuong/fi/workflow";
import { compressPhotoToDataUrl } from "@/lib/photo";
import { FiEditor } from "./FiEditor";
import {
  actionNames,
  asDate,
  executionLabels,
  fiActor,
  fiRequest,
  jsonBody,
  statuses,
  statusTone,
  units,
  type FiDetail,
  type FiOverview
} from "./model";

function historyStatus(value?: string) {
  if (!value) return "";
  const normalized = value.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
  return statuses[normalized] ?? value;
}

export function FiDetailDialog({
  id,
  overview,
  today,
  onClose,
  onChange
}: {
  id: string;
  overview: FiOverview;
  today: string;
  onClose: () => void;
  onChange: () => void;
}) {
  const [data, setData] = useState<FiDetail>();
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState("");
  const [edit, setEdit] = useState(false);
  const [execution, setExecution] = useState("in_progress");
  const mounted = useRef(false);
  const path = "/items/" + encodeURIComponent(id);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    fiRequest<FiDetail>("/" + encodeURIComponent(id), { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
          setExecution(
            result.item.execution_status === "auto_completed"
              ? "completed"
              : result.item.execution_status || "in_progress"
          );
        }
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [id, version]);
  const changed = (message: string) => {
    setNotice(message);
    setError("");
    setAction("");
    setEdit(false);
    setVersion((n) => n + 1);
    onChange();
  };
  async function mutate(url: string, init: RequestInit, message: string, close = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fiRequest(url, init);
      if (close) {
        onChange();
        onClose();
      } else if (mounted.current) changed(message);
    } catch (err) {
      if (mounted.current) setError(err instanceof Error ? err.message : "Thao tác chưa hoàn tất.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  const closeDialog = () => {
    if (!busy) onClose();
  };
  const item = data?.item;
  const allowed = item ? fiAllowedActions(fiActor(overview), item) : [];
  const transition = Object.entries(actionNames)
    .filter(([key]) => allowed.some((v) => v === key))
    .filter(([key]) => !(item?.status === "submitted" && key === "submit"));
  const actions = transition.map(([value, label]) => ({ value, label }));
  if (allowed.includes("execution")) actions.push({ value: "execution", label: "Cập nhật tiến độ" });
  if (allowed.includes("assign_khmt")) actions.push({ value: "assign_khmt", label: "Gán tháng KHMT" });
  if (allowed.includes("unassign_khmt") && item?.consider_for_khmt)
    actions.push({ value: "unassign_khmt", label: "Bỏ gán tháng KHMT" });
  if (allowed.includes("delete")) actions.push({ value: "delete", label: "Xóa bản nháp" });
  const submitAction = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!item || !action) return;
    if (action === "delete") {
      void mutate(path + "?revision=" + item.revision, { method: "DELETE" }, "", true);
      return;
    }
    const form = new FormData(e.currentTarget);
    const body: Record<string, unknown> = {
      action,
      revision: item.revision,
      reason: String(form.get("reason") ?? "").trim()
    };
    if (action === "assign_khmt")
      [body.khmt_year, body.khmt_month] = String(form.get("period")).split("-").map(Number);
    if (action === "execution")
      Object.assign(body, {
        execution_status: execution,
        execution_note: String(form.get("execution_note") ?? "").trim(),
        completion_date: String(form.get("completion_date") ?? "") || null
      });
    void mutate(path + "/actions", jsonBody("POST", body), "Đã cập nhật sáng kiến.");
  };
  const imageStages = [
    ["registration", "Ảnh đăng ký"],
    ["completion", "Ảnh hoàn thành"]
  ].filter(([stage]) => allowed.some((v) => v === "image_" + stage));
  return (
    <Dialog
      className="fi fi-dialog sm:max-w-3xl"
      title={item?.title ?? "Chi tiết sáng kiến"}
      eyebrow={item?.sk_code}
      onClose={closeDialog}
    >
      <div className="fi-controls fi-dialog-top">
        {item && <Badge tone={statusTone[item.status]}>{statuses[item.status]}</Badge>}
        <Button variant="secondary" size="sm" disabled={busy} onClick={closeDialog}>
          Đóng
        </Button>
      </div>
      {error && (
        <div role="alert" className="fi-error">
          {error}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              setError("");
              setVersion(version + 1);
            }}
          >
            Tải lại chi tiết
          </button>
        </div>
      )}
      {notice && (
        <p className="fi-notice" role="status">
          {notice}
        </p>
      )}
      {!item || !data ? (
        !error && <p role="status">Đang tải chi tiết…</p>
      ) : edit ? (
        <FiEditor
          item={item}
          period={`${item.registration_year}-${String(item.registration_month).padStart(2, "0")}`}
          onSaved={() => changed("Đã lưu thay đổi.")}
          onCancel={() => setEdit(false)}
        />
      ) : (
        <>
          <p className="fi-meta">
            {item.author_name} · {units[item.org_unit_id] ?? item.org_unit_id} · {asDate(item.created_at)}
          </p>
          <dl className="fi-fields">
            <dt>Nội dung cải tiến</dt>
            <dd>{item.content_description}</dd>
            <dt>Kế hoạch hoàn thành</dt>
            <dd>{item.completion_plan}</dd>
            {item.execution_status && (
              <>
                <dt>Tiến độ thực hiện</dt>
                <dd>
                  {executionLabels[item.execution_status]}
                  {item.execution_note && " · " + item.execution_note}
                </dd>
              </>
            )}
            {item.consider_for_khmt && (
              <>
                <dt>Tháng KHMT</dt>
                <dd>
                  {item.khmt_month}/{item.khmt_year}
                </dd>
              </>
            )}
            {item.fi_coordinator_comments && (
              <>
                <dt>Nhận xét điều phối</dt>
                <dd>{item.fi_coordinator_comments}</dd>
              </>
            )}
            {item.workshop_leader_conclusion && (
              <>
                <dt>Kết luận của Xưởng</dt>
                <dd>{item.workshop_leader_conclusion}</dd>
              </>
            )}
            {item.decision_note && (
              <>
                <dt>Ghi chú quyết định</dt>
                <dd>{item.decision_note}</dd>
              </>
            )}
          </dl>
          {allowed.includes("edit") && (
            <Button variant="secondary" disabled={busy} onClick={() => setEdit(true)}>
              Sửa nội dung
            </Button>
          )}
          {(data.images.length > 0 || imageStages.length > 0) && (
            <section className="fi-section">
              <h3>Ảnh minh chứng</h3>
              {data.images.length > 0 && (
                <ul className="fi-images">
                  {data.images.map((image) => (
                    <li key={image.id}>
                      {image.signed_url ? (
                        <a href={image.signed_url} target="_blank" rel="noreferrer" className="focus-ring">
                          {/* Signed Storage URLs are private and must bypass the shared Next image cache. */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={image.signed_url} loading="lazy" alt={image.file_name} />
                        </a>
                      ) : (
                        <span>Ảnh chưa khả dụng</span>
                      )}
                      <small>{image.stage === "completion" ? "Hoàn thành" : "Đăng ký"}</small>
                      {canDeleteFiImage(fiActor(overview), item, image) && (
                        <button
                          type="button"
                          className="fi-text-action"
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm("Xóa ảnh minh chứng này?"))
                              void mutate(
                                path +
                                  "/images?revision=" +
                                  item.revision +
                                  "&image_id=" +
                                  encodeURIComponent(image.id),
                                { method: "DELETE" },
                                "Đã xóa ảnh."
                              );
                          }}
                        >
                          Xóa ảnh
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {imageStages.length > 0 && (
                <form
                  className="fi-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    const file = form.get("file");
                    if (!(file instanceof File) || !file.size || file.size > 10 * 1024 * 1024) {
                      setError("Chọn một ảnh tối đa 10 MB.");
                      return;
                    }
                    if (file.size > 4 * 1024 * 1024) {
                      setBusy(true);
                      try {
                        const url = await compressPhotoToDataUrl(file);
                        form.set(
                          "file",
                          await (await fetch(url)).blob(),
                          file.name.replace(/\.[^.]+$/, "") + ".jpg"
                        );
                      } catch {
                        setError("Chưa tối ưu được ảnh. Hãy chọn ảnh nhỏ hơn.");
                        return;
                      } finally {
                        setBusy(false);
                      }
                    }
                    form.set("revision", String(item.revision));
                    void mutate(path + "/images", { method: "POST", body: form }, "Đã tải ảnh lên.");
                  }}
                >
                  <div className="fi-filters">
                    <label>
                      Giai đoạn ảnh
                      <select name="stage">
                        {imageStages.map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Chọn ảnh
                      <input type="file" name="file" required accept="image/jpeg,image/png,image/webp" />
                    </label>
                  </div>
                  <Button size="sm" variant="secondary" disabled={busy} type="submit">
                    Tải ảnh lên
                  </Button>
                </form>
              )}
            </section>
          )}
          {!!actions.length && (
            <section className="fi-section">
              <h3>Xử lý sáng kiến</h3>
              <form className="fi-form" onSubmit={submitAction}>
                <label>
                  Thao tác
                  <select value={action} required onChange={(e) => setAction(e.target.value)}>
                    <option value="">Chọn thao tác</option>
                    {actions.map(({ value, label }) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                {action === "assign_khmt" && (
                  <label>
                    Tháng tính KHMT
                    <input name="period" type="month" required defaultValue={today.slice(0, 7)} />
                  </label>
                )}
                {action === "execution" && (
                  <>
                    <label>
                      Trạng thái thực hiện
                      <select value={execution} onChange={(e) => setExecution(e.target.value)}>
                        {["in_progress", "paused", "completed"].map((v) => (
                          <option value={v} key={v}>
                            {executionLabels[v]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Ngày hoàn thành{execution === "in_progress" ? " dự kiến" : ""}
                      <input name="completion_date" type="date" required={execution !== "paused"} />
                    </label>
                    <label>
                      Ghi chú tiến độ
                      <textarea rows={2} name="execution_note" required={execution === "paused"} />
                    </label>
                  </>
                )}
                {action in actionNames && (
                  <label>
                    Ghi chú
                    {["reject", "defer", "cancel", "request_info"].includes(action) ? " (bắt buộc)" : ""}
                    <textarea
                      name="reason"
                      rows={2}
                      required={["reject", "defer", "cancel", "request_info"].includes(action)}
                    />
                  </label>
                )}
                {action && (
                  <Button type="submit" disabled={busy} variant={action === "delete" ? "danger" : "primary"}>
                    {busy ? "Đang lưu…" : action === "delete" ? "Xác nhận xóa bản nháp" : "Xác nhận thao tác"}
                  </Button>
                )}
              </form>
            </section>
          )}
          <details className="fi-more fi-section">
            <summary>Lịch sử trạng thái ({item.status_history.length})</summary>
            <ol className="fi-timeline">
              {[...item.status_history].reverse().map((entry, i) => (
                <li key={i}>
                  <strong>{historyStatus(entry.to_status) || "Cập nhật"}</strong>
                  <span>
                    {asDate(entry.changed_at)} · {entry.changed_by_name || entry.changed_by || "Hệ thống"}
                  </span>
                  {entry.reason && <p>{entry.reason}</p>}
                </li>
              ))}
            </ol>
          </details>
          {data.audit.length > 0 && (
            <details className="fi-more fi-section">
              <summary>Nhật ký FI ({data.audit.length})</summary>
              <ol className="fi-timeline">
                {data.audit.map((entry) => (
                  <li key={entry.id}>
                    <strong>{actionNames[entry.action] ?? entry.action}</strong>
                    <span>
                      {asDate(entry.created_at)} · {entry.actor_name || entry.actor}
                    </span>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </>
      )}
    </Dialog>
  );
}
