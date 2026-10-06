import type { SupabaseClient } from "@supabase/supabase-js";
import { loadBdttSnapshot } from "@/lib/api/bdttSnapshot";
import { canManageBdttTasks, canViewProfile, canViewTask } from "@/lib/permissions";

export const getScopedBdttManagerIds = async (
  supabase: SupabaseClient,
  options: {
    readonly campaignId: string;
    readonly taskId?: string | null;
    readonly profileId?: string | null;
    readonly excludeId?: string;
  }
): Promise<string[]> => {
  const snapshot = await loadBdttSnapshot(supabase, options.campaignId);
  const task = options.taskId
    ? snapshot.tasks.find((item) => item.id === options.taskId)
    : null;
  const profile = options.profileId
    ? snapshot.profiles.find((item) => item.id === options.profileId)
    : null;
  return snapshot.profiles.flatMap((managerProfile): string[] => {
    if (!managerProfile.canLogin) return [];
    const account = { ...managerProfile };
    if (!canManageBdttTasks(account)) return [];
    const inScope = task
      ? canViewTask(account, task, snapshot.profiles)
      : profile
        ? canViewProfile(account, profile)
        : false;
    return inScope && managerProfile.id !== options.excludeId ? [managerProfile.id] : [];
  });
};
