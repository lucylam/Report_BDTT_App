export interface FiWorkflowActor {
  role: string;
  employeeId: string;
  unitId: string | null;
}

export interface FiWorkflowItem {
  status: string;
  author_employee_id: string | null;
  created_by: string | null;
  org_unit_id: string;
  is_historical_import?: boolean;
}

const decisions = { approve: "approved", reject: "rejected", defer: "deferred" } as const;
const transitions: Record<string, Readonly<Record<string, string>>> = {
  draft: { submit: "submitted", cancel: "cancelled" },
  submitted: {
    submit: "submitted",
    cancel: "cancelled",
    request_info: "need_more_info",
    review: "reviewed",
    ...decisions
  },
  need_more_info: { submit: "submitted", cancel: "cancelled" },
  reviewed: { ...decisions, cancel: "cancelled" },
  approved: { ...decisions, complete: "completed" },
  rejected: decisions,
  deferred: decisions
};

export type FiAction =
  | "submit"
  | "cancel"
  | "request_info"
  | "review"
  | "approve"
  | "reject"
  | "defer"
  | "complete"
  | "edit"
  | "delete"
  | "assign_khmt"
  | "unassign_khmt"
  | "execution"
  | "image_registration"
  | "image_completion";

export const fiNextStatus = (status: string, action: string): string | undefined =>
  Object.hasOwn(transitions, status) && Object.hasOwn(transitions[status], action)
    ? transitions[status][action]
    : undefined;

export const canCreateFi = (actor: FiWorkflowActor): boolean =>
  ["staff", "team_account", "fi_coordinator", "fi_admin"].includes(actor.role);

export const fiAllowedActions = (actor: FiWorkflowActor, item: FiWorkflowItem): FiAction[] => {
  if (!canCreateFi(actor)) return [];
  const owner = [item.author_employee_id, item.created_by].includes(actor.employeeId);
  const admin = actor.role === "fi_admin";
  const coordinator = actor.role === "fi_coordinator";
  const team = actor.role === "team_account" && actor.unitId === item.org_unit_id;
  if (item.status === "draft" && !owner) return [];
  // Tác giả chỉ sửa, hủy, đổi ảnh khi sáng kiến chưa qua bước thẩm định đầu tiên.
  const editable = ["draft", "submitted", "need_more_info"].includes(item.status);
  const actions: FiAction[] = [];
  for (const action of Object.keys(transitions[item.status] ?? {}) as FiAction[]) {
    if (item.is_historical_import && !(action in decisions)) continue;
    if (action === "submit" || action === "cancel") {
      if (admin || (owner && !(action === "cancel" && !editable))) actions.push(action);
    } else if (admin || (coordinator && (!owner || action === "complete" || action === "review"))) {
      actions.push(action);
    }
  }
  const publicItem = ["approved", "completed"].includes(item.status);
  const inProgress = ["submitted", "need_more_info", "reviewed", "rejected", "deferred"].includes(item.status);
  if (editable && owner) actions.push("edit");
  if ((admin || owner) && item.status === "draft") actions.push("delete");
  if (publicItem && (admin || team)) actions.push("assign_khmt", "unassign_khmt");
  if (publicItem && (owner || admin || coordinator || team)) actions.push("image_completion", "execution");
  if (inProgress && owner) actions.push("execution");
  if ((owner && editable) || admin) actions.push("image_registration");
  return actions;
};

export const canDeleteFiImage = (
  actor: FiWorkflowActor,
  item: FiWorkflowItem,
  image: { stage: string; uploaded_by: string }
): boolean => {
  if (actor.role === "fi_admin") return true;
  if (!canCreateFi(actor)) return false;
  if (["approved", "completed"].includes(item.status)) {
    return (
      image.stage === "completion" &&
      (actor.employeeId === image.uploaded_by ||
        actor.role === "fi_coordinator" ||
        (actor.role === "team_account" && actor.unitId === item.org_unit_id))
    );
  }
  return fiAllowedActions(actor, item).includes("edit");
};

export const fiNoteRequired = (action: string): boolean =>
  ["reject", "defer", "cancel", "request_info"].includes(action);
