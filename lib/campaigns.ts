import type { CampaignStatus, CampaignSummary } from "@/types/domain";

export const campaignStatusLabels: Readonly<Record<CampaignStatus, string>> = {
  draft: "Đang chuẩn bị",
  active: "Đang hoạt động",
  closing: "Đang khóa dữ liệu",
  archived: "Đã lưu trữ",
  correction: "Đang hiệu chỉnh"
};

export const isCampaignReadOnly = (campaign: CampaignSummary | null): boolean =>
  campaign?.status === "archived" || campaign?.status === "closing";

export const canWriteCampaign = (
  campaign: CampaignSummary | null,
  isDataAdmin: boolean
): boolean =>
  campaign?.status === "active" ||
  Boolean(isDataAdmin && campaign?.status === "correction");

export const getCampaignDisplayName = (
  campaign: CampaignSummary | null
): string => campaign?.name || campaign?.code || "BDTT";
