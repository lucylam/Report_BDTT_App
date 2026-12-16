import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alert, Badge, Button, Dialog, Field, Icon, Input, SectionSkeleton, Select, Textarea } from "@/components/ui";
import { canDeleteFiImage, fiAllowedActions } from "@/lib/xuong/fi/workflow";
import { FI_DOC_ACCEPT, FI_IMAGE_ACCEPT, uploadFiDocuments, uploadFiImages } from "./image";
import { FiEditor } from "./FiEditor";
import {
  actionNames,
  asDate,
  auditLabel,
  fileSizeLabel,
  planInfo,
  reasonLabel,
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
  const uploadImage = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!item || busy) return;
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) {
      setError("Chọn ít nhất một ảnh.");
      return;
    }
    const stage = (String(form.get("stage") || imageStages[0][0]) as "registration" | "completion");
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await uploadFiImages(item.id, files, stage, item.revision);
      formEl.reset();
      if (mounted.current) changed(files.length > 1 ? `Đã tải ${files.length} ảnh lên.` : "Đã tải ảnh lên.");
    } catch (err) {
      if (mounted.current) {
        setError(err instanceof Error ? err.message : "Chưa tải được ảnh.");
        setVersion((n) => n + 1);
        onChange();
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  const uploadDocuments = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!item || busy) return;
    const formEl = e.currentTarget;
    const files = new FormData(formEl).getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return setError("Chọn ít nhất một tài liệu.");
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await uploadFiDocuments(item.id, files, item.revision);
      formEl.reset();
      if (mounted.current) changed(files.length > 1 ? `Đã tải ${files.length} tài liệu lên.` : "Đã tải tài liệu lên.");
    } catch (err) {
      if (mounted.current) {
        setError(err instanceof Error ? err.message : "Chưa tải được tài liệu.");
        setVersion((n) => n + 1);
        onChange();
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  const deleteImage = (imageId: string) => {
    if (!item || !window.confirm("Xóa tệp đính kèm này?")) return;
    void mutate(
      path + "/images?revision=" + item.revision + "&image_id=" + encodeURIComponent(imageId),
      { method: "DELETE" },
      "Đã xóa tệp."
    );
  };
  const documents = data ? data.images.filter((img) => img.stage === "document") : [];
  const noteRequired = ["reject", "defer", "cancel", "request_info"].includes(action);
  const imageGroups = data
    ? (
        [
          ["registration", "Ảnh đăng ký"],
          ["completion", "Ảnh hoàn thành"]
        ] as const
      )
        .map(([stage, label]) => ({ stage, label, images: data.images.filter((img) => img.stage === stage) }))
        .filter((g) => g.images.length > 0)
    : [];

  return (
    <Dialog
      className="fi fi-dialog relative sm:!max-w-5xl"
      title={item?.title ?? "Chi tiết SK-CTKT"}
      eyebrow={item?.sk_code}
      onClose={closeDialog}
    >
      <button
        type="button"
        aria-label="Đóng"
        className="fi-close focus-ring"
        disabled={busy}
        onClick={closeDialog}
      >
        <Icon className="h-4 w-4" name="close" />
      </button>
      {item && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <Badge tone={statusTone[item.status] ?? "neutral"}>{statuses[item.status] ?? item.status}</Badge>
          {item.execution_status && (
            <Badge tone="neutral">{executionLabels[item.execution_status] ?? item.execution_status}</Badge>
          )}
          {item.consider_for_khmt && (
            <Badge tone="primary">
              KHMT {item.khmt_month}/{item.khmt_year}
            </Badge>
          )}
        </div>
      )}
      {error && (
        <Alert className="mt-3" tone="danger">
          {error}{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => {
              setError("");
              setVersion(version + 1);
            }}
          >
            Tải lại
          </button>
        </Alert>
      )}
      {notice && (
        <Alert className="mt-3" tone="success">
          <span role="status">{notice}</span>
        </Alert>
      )}
      {!item || !data ? (
        !error && <SectionSkeleton label="Đang tải chi tiết…" rows={4} />
      ) : edit ? (
        <FiEditor
          item={item}
          period={`${item.registration_year}-${String(item.registration_month).padStart(2, "0")}`}
          onSaved={() => changed("Đã lưu thay đổi.")}
          onCancel={() => setEdit(false)}
        />
      ) : (
        <div className="fi-detail">
          <div className="fi-detail-main">
            <section className="fi-block">
              <h3 className="fi-block-title">Nội dung đăng ký</h3>
              <p className="fi-prose">{item.content_description}</p>
            </section>
            <section className="fi-block">
              <h3 className="fi-block-title">Kế hoạch hoàn thành</h3>
              <p className="fi-prose">{item.completion_plan}</p>
            </section>
            {item.execution_note && (
              <section className="fi-block">
                <h3 className="fi-block-title">Ghi chú tiến độ</h3>
                <p className="fi-prose">{item.execution_note}</p>
              </section>
            )}
            {(
              [
                ["Nhận xét điều phối", item.fi_coordinator_comments],
                ["Kết luận của Xưởng", item.workshop_leader_conclusion],
                ["Ghi chú quyết định", item.decision_note]
              ] as const
            )
              .filter(([, v]) => v)
              .map(([label, v]) => (
                <section className="fi-block" key={label}>
                  <h3 className="fi-block-title">{label}</h3>
                  <p className="fi-prose">{v}</p>
                </section>
              ))}
            {(imageGroups.length > 0 || imageStages.length > 0) && (
              <section className="fi-block">
                <h3 className="fi-block-title">Ảnh minh chứng</h3>
                {imageGroups.map((group) => (
                  <div key={group.stage} className="grid gap-1.5">
                    {imageGroups.length > 1 || group.stage === "completion" ? (
                      <p className="fi-sub">
                        {group.label} · {group.images.length}
                      </p>
                    ) : null}
                    <ul className="fi-gallery">
                      {group.images.map((image) => (
                        <li key={image.id}>
                          {image.signed_url ? (
                            <a href={image.signed_url} target="_blank" rel="noreferrer" className="focus-ring">
                              {/* Signed Storage URLs are private and must bypass the shared Next image cache. */}
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={image.signed_url} loading="lazy" alt={image.file_name} />
                            </a>
                          ) : (
                            <span className="fi-gallery-missing">Ảnh chưa khả dụng</span>
                          )}
                          {canDeleteFiImage(fiActor(overview), item, image) && (
                            <button
                              type="button"
                              className="fi-gallery-del focus-ring"
                              aria-label={`Xóa ảnh ${image.file_name}`}
                              title="Xóa ảnh"
                              disabled={busy}
                              onClick={() => deleteImage(image.id)}
                            >
                              <Icon className="h-3.5 w-3.5" name="close" strokeWidth={2.2} />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {imageGroups.length === 0 && <p className="fi-sub">Chưa có ảnh.</p>}
                {imageStages.length > 0 && (
                  <form className="fi-upload" onSubmit={uploadImage}>
                    {imageStages.length > 1 && (
                      <Select aria-label="Giai đoạn ảnh" name="stage" className="w-auto">
                        {imageStages.map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    )}
                    <input
                      aria-label="Chọn ảnh"
                      className="fi-file focus-ring"
                      type="file"
                      name="file"
                      multiple
                      required
                      accept={FI_IMAGE_ACCEPT}
                    />
                    <Button size="sm" variant="secondary" disabled={busy} type="submit">
                      <Icon className="h-4 w-4" name="upload" />
                      Tải ảnh lên
                    </Button>
                  </form>
                )}
              </section>
            )}
            {(documents.length > 0 || imageStages.length > 0) && (
              <section className="fi-block">
                <h3 className="fi-block-title">Tài liệu đính kèm</h3>
                {documents.length > 0 ? (
                  <ul className="fi-docs">
                    {documents.map((doc) => (
                      <li key={doc.id}>
                        <span className="fi-doc-ext">{doc.file_name.split(".").pop()?.toUpperCase()}</span>
                        {doc.signed_url ? (
                          <a className="fi-doc-name focus-ring" href={doc.signed_url} rel="noreferrer">
                            {doc.file_name}
                          </a>
                        ) : (
                          <span className="fi-doc-name">{doc.file_name}</span>
                        )}
                        <span className="fi-sub">{fileSizeLabel(doc.file_size)}</span>
                        {canDeleteFiImage(fiActor(overview), item, doc) && (
                          <button
                            type="button"
                            className="fi-doc-del focus-ring"
                            aria-label={`Xóa tài liệu ${doc.file_name}`}
                            title="Xóa tài liệu"
                            disabled={busy}
                            onClick={() => deleteImage(doc.id)}
                          >
                            <Icon className="h-3.5 w-3.5" name="close" strokeWidth={2.2} />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="fi-sub">Chưa có tài liệu.</p>
                )}
                {imageStages.length > 0 && (
                  <form className="fi-upload" onSubmit={uploadDocuments}>
                    <input
                      aria-label="Chọn tài liệu"
                      className="fi-file focus-ring"
                      type="file"
                      name="file"
                      multiple
                      required
                      accept={FI_DOC_ACCEPT}
                    />
                    <Button size="sm" variant="secondary" disabled={busy} type="submit">
                      <Icon className="h-4 w-4" name="upload" />
                      Tải tài liệu lên
                    </Button>
                  </form>
                )}
              </section>
            )}
          </div>
          <aside className="fi-detail-side">
            <dl className="fi-facts">
              <div>
                <dt>Tác giả</dt>
                <dd>{item.author_name}</dd>
              </div>
              <div>
                <dt>Đơn vị</dt>
                <dd>{units[item.org_unit_id] ?? item.org_unit_id}</dd>
              </div>
              {item.created_by && item.author_employee_id && item.created_by !== item.author_employee_id && (
                <div>
                  <dt>Đăng ký hộ bởi</dt>
                  <dd>{overview.authors.find((a) => a.id === item.created_by)?.full_name ?? item.created_by}</dd>
                </div>
              )}
              {planInfo(item).date && (
                <div>
                  <dt>{planInfo(item).done ? "Ngày hoàn thành" : "Dự kiến hoàn thành"}</dt>
                  <dd>{planInfo(item).date}</dd>
                </div>
              )}
              <div>
                <dt>Tháng đăng ký</dt>
                <dd>
                  {item.registration_month}/{item.registration_year}
                </dd>
              </div>
              <div>
                <dt>Tạo lúc</dt>
                <dd>{asDate(item.created_at)}</dd>
              </div>
            </dl>
            {(allowed.includes("edit") || actions.some((a) => a.value === "cancel")) && (
              <div className="flex gap-2">
                {allowed.includes("edit") && (
                  <Button size="sm" variant="secondary" full disabled={busy} onClick={() => setEdit(true)}>
                    Sửa nội dung
                  </Button>
                )}
                {actions.some((a) => a.value === "cancel") && (
                  <Button size="sm" variant="ghost" full disabled={busy} onClick={() => setAction("cancel")}>
                    Hủy SK-CTKT
                  </Button>
                )}
              </div>
            )}
            {!!actions.length && (
              <form className="fi-actions" onSubmit={submitAction}>
                <h3 className="fi-block-title">Xử lý SK-CTKT</h3>
                <Field label="Thao tác">
                  <Select value={action} required onChange={(e) => setAction(e.target.value)}>
                    <option value="">Chọn thao tác</option>
                    {actions.map(({ value, label }) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                {action === "assign_khmt" && (
                  <Field label="Tháng tính KHMT">
                    <Input name="period" type="month" required defaultValue={today.slice(0, 7)} />
                  </Field>
                )}
                {action === "execution" && (
                  <>
                    <Field label="Trạng thái thực hiện">
                      <Select value={execution} onChange={(e) => setExecution(e.target.value)}>
                        {["in_progress", "paused", "completed"].map((v) => (
                          <option value={v} key={v}>
                            {executionLabels[v]}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={`Ngày hoàn thành${execution === "in_progress" ? " dự kiến" : ""}`}>
                      <Input name="completion_date" type="date" required={execution !== "paused"} />
                    </Field>
                    <Field label="Ghi chú tiến độ">
                      <Textarea rows={2} name="execution_note" required={execution === "paused"} />
                    </Field>
                  </>
                )}
                {action in actionNames && (
                  <Field label={`Ghi chú${noteRequired ? " (bắt buộc)" : ""}`}>
                    <Textarea name="reason" rows={2} required={noteRequired} />
                  </Field>
                )}
                {action && (
                  <Button type="submit" full disabled={busy} variant={action === "delete" ? "danger" : "primary"}>
                    {busy ? "Đang lưu…" : action === "delete" ? "Xác nhận xóa bản nháp" : "Xác nhận thao tác"}
                  </Button>
                )}
              </form>
            )}
            <details className="fi-history">
              <summary>Lịch sử trạng thái · {item.status_history.length}</summary>
              <ol>
                {[...item.status_history].reverse().map((entry, i) => (
                  <li key={i}>
                    <strong>{historyStatus(entry.to_status) || "Cập nhật"}</strong>
                    <span>
                      {asDate(entry.changed_at)} · {entry.changed_by_name || (entry.changed_by && entry.changed_by !== "system" ? entry.changed_by : "Hệ thống")}
                    </span>
                    {entry.reason && <p>{reasonLabel(entry.reason)}</p>}
                  </li>
                ))}
              </ol>
            </details>
            {data.audit.length > 0 && (
              <details className="fi-history">
                <summary>Nhật ký thao tác · {data.audit.length}</summary>
                <ol>
                  {data.audit.map((entry) => (
                    <li key={entry.id}>
                      <strong>{auditLabel(entry.action)}</strong>
                      <span>
                        {asDate(entry.created_at)} · {entry.actor_name || (entry.actor && entry.actor !== "system" ? entry.actor : "Hệ thống")}
                      </span>
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </aside>
        </div>
      )}
    </Dialog>
  );
}
