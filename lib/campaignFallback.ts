/**
 * Tải dữ liệu theo đợt BDTT đang lưu trên máy; nếu không được (đợt cũ, đợt demo
 * "campaign-bdtt-2026" của trình duyệt chưa có dữ liệu, đợt đã bị bỏ quyền) thì tải lại
 * với đợt mặc định do máy chủ chọn. Không thử lại khi máy chủ báo chưa đăng nhập.
 */
export const loadWithCampaignFallback = async <
  T extends { readonly data: unknown; readonly unauthorized: boolean }
>(
  campaignId: string | null | undefined,
  load: (campaignId?: string | null) => Promise<T>
): Promise<T> => {
  const first = await load(campaignId);
  if (first.data || first.unauthorized || !campaignId) return first;
  return load(undefined);
};
