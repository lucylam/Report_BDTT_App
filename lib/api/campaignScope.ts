import { getScopedAppData, isDataAdminAccount, isGlobalReadOnlyAccount, isZoneViewerAccount } from "@/lib/permissions";
import type { AppData, AuthAccount, CampaignMember } from "@/types/domain";

const isFullCampaignManager = (member: CampaignMember | undefined): boolean =>
  member?.roleCode === "toTruong" || member?.roleCode === "supervisor";

export const getCampaignScopedAppData = ({
  data,
  account,
  profileId
}: {
  readonly data: AppData;
  readonly account: AuthAccount;
  readonly profileId: string;
}): AppData => {
  if (isDataAdminAccount(account) || isGlobalReadOnlyAccount(account)) return data;
  if (isZoneViewerAccount(account)) return getScopedAppData(data, account);

  const campaignMembers = data.campaignMembers ?? [];
  const currentMember = campaignMembers.find(
    (member) => member.profileId === profileId && member.isActive
  );
  if (!currentMember) return { ...data, profiles: [], tasks: [], progress: [] };
  if (isFullCampaignManager(currentMember)) return data;

  const managedGroupIds = new Set(currentMember.managedGroupIds);
  const managedSubgroupIds = new Set(currentMember.managedSubgroupIds);
  if (managedGroupIds.size === 0 && ["nhomTruong", "nhomPho"].includes(currentMember.roleCode) && currentMember.groupId) {
    managedGroupIds.add(currentMember.groupId);
  }
  if (managedSubgroupIds.size === 0 && currentMember.roleCode === "pnt" && currentMember.subgroupId) {
    managedSubgroupIds.add(currentMember.subgroupId);
  }

  const visibleMemberIds = new Set(
    campaignMembers
      .filter((member) =>
        member.id === currentMember.id ||
        (member.groupId ? managedGroupIds.has(member.groupId) : false) ||
        (member.subgroupId ? managedSubgroupIds.has(member.subgroupId) : false)
      )
      .map((member) => member.id)
  );
  const tasks = data.tasks.filter((task) =>
    (task.assignedMemberId ? visibleMemberIds.has(task.assignedMemberId) : false) ||
    (task.reporterMemberId ? visibleMemberIds.has(task.reporterMemberId) : false) ||
    task.assignedTo === account.id ||
    task.reporterId === account.id
  );
  const taskIds = new Set(tasks.map((task) => task.id));
  const profileIds = new Set(
    tasks.flatMap((task) => [task.assignedTo, task.reporterId]).filter((id): id is string => Boolean(id))
  );
  return {
    ...data,
    profiles: data.profiles.filter((profile) => profile.id === account.id || profileIds.has(profile.id)),
    tasks,
    progress: data.progress.filter((record) => taskIds.has(record.taskId))
  };
};
