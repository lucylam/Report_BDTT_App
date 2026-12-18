/**
 * Mẫu Google Sheet chung báo cáo tuần đội (docs/06 mục 6, reference/mau-bao-cao-tuan-doi.xlsx).
 * Tên tab bắt đầu bằng số là hợp đồng với đội. Tên cột theo đúng bảng các đội đang gõ (aliases), đội dán thẳng
 * bảng từ sheet tuần sang, hàng tiêu đề có thể nằm ở 10 hàng đầu (anh Vinh chọn 09/12/2026).
 */

/** Đội lập báo cáo tuần. Tổ trực ca chưa làm (docs/11 #16, Mở). */
export const WEEKLY_TEAM_IDS = ["tbch", "tbhtdk", "tbdl"] as const;
export type WeeklyTeamId = (typeof WEEKLY_TEAM_IDS)[number];

export const isWeeklyTeam = (value: unknown): value is WeeklyTeamId =>
  typeof value === "string" && (WEEKLY_TEAM_IDS as readonly string[]).includes(value);

/** Tên mục 8 theo đội (mockup CHUYEN). */
export const SPECIALTY_TITLES: Readonly<Record<WeeklyTeamId, string>> = {
  tbch: "Hệ thống quan trắc (EMS)",
  tbhtdk: "Tồn đọng thiết bị F&G và PCCC",
  tbdl: "Hệ thống chuyên ngành"
};

export type WeeklyColumnKind = "id" | "text" | "date" | "pct" | "num" | "emp" | "flag" | "month";

export interface WeeklyColumn {
  /** Khóa tiếng Anh lưu trong wr_reports.data/snapshot (docs/13). */
  readonly key: string;
  /** Tên cột chuẩn của mẫu (snake_case tiếng Việt), dùng khi đọc sheet. */
  readonly name: string;
  readonly kind: WeeklyColumnKind;
  /**
   * Tên cột các đội đang gõ trong báo cáo tuần (hàng tiêu đề). So khớp không dấu, không phân biệt hoa thường,
   * cho phép tiêu đề dài hơn (vd. "Tổng số WO theo KH tháng 12" khớp "Tổng số WO theo KH tháng").
   * Tên cũ dạng snake_case vẫn nhận.
   */
  readonly aliases?: readonly string[];
  /** Cột DanhMuc để kiểm giá trị (chỉ cảnh báo); `{doi}` thay bằng mã đội. */
  readonly list?: string;
  /** Nên có giá trị: trống thì cảnh báo. */
  readonly required?: boolean;
}

/** Khóa mục lưu trong JSON (tiếng Anh, docs/13); tên tab sheet giữ nguyên. */
export type WeeklySectionKey =
  | "pm_monthly"
  | "pm_backlog"
  | "corrective"
  | "adhoc"
  | "other"
  | "targets"
  | "projects"
  | "specialty"
  | "next_week";

export interface WeeklySectionSpec {
  readonly key: WeeklySectionKey;
  readonly tab: string;
  readonly no: string;
  readonly title: string;
  readonly columns: readonly WeeklyColumn[];
  /** Cột chính (tên việc). Phải có ít nhất một cột trong danh sách, nếu không là lỗi chặn. Dòng trống cột chính và STT = dòng con của việc phía trên. */
  readonly main: readonly string[];
  /** Tiền tố ID tự sinh khi đội không đặt ID. */
  readonly idPrefix: string;
}

/** Tên cột mẫu → khóa lưu trữ tiếng Anh. Khóa không có ở đây giữ nguyên. */
export const WEEKLY_COLUMN_KEYS: Readonly<Record<string, string>> = {
  stt: "seq",
  thang: "month",
  to_chuyen_mon: "work_group",
  thuc_hien: "done",
  tuan: "week_done",
  to: "crew",
  ghi_chu: "note",
  tien_do_chi_tiet: "progress_detail",
  wo_tagname: "wo_tag",
  ly_do: "reason",
  huong_xu_ly: "action_plan",
  phu_trach: "owner",
  da_xu_ly: "resolved",
  hang_muc_tag: "item_tag",
  wo: "wo",
  noi_dung: "content",
  nguyen_nhan: "cause",
  khu_vuc: "area",
  bat_dau: "start_date",
  ket_thuc: "end_date",
  ket_qua: "result",
  tien_do: "progress",
  tinh_hinh: "status_note",
  hang_muc: "item",
  loai: "category",
  noi_dung_yeu_cau: "requirement",
  ke_hoach: "planned",
  tich_luy: "accumulated",
  don_vi: "unit",
  thuong_xuyen: "recurring",
  ten_cong_viec: "title",
  moc: "milestone",
  len_xuong: "to_workshop",
  link_anh: "photo_link",
  he_thong: "system",
  ton_dong_phat_sinh: "origin",
  thiet_bi: "equipment",
  tinh_trang: "condition",
  ngay: "date",
  xu_ly_hien_tai: "current_action",
  giai_phap: "solution",
  du_kien: "expected",
  mua_sam: "procurement",
  thoi_gian: "timing",
  lap_lai: "repeat",
  // Cờ web tự thêm khi đọc
  id_tu_dong: "auto_id",
  ket_qua_tu_dong: "auto_result"
};

/** Tên cột mẫu → khóa lưu trữ. */
export const columnKeyOf = (name: string): string => (name === "ID" ? "id" : WEEKLY_COLUMN_KEYS[name] ?? name);

const c = (name: string, kind: WeeklyColumnKind = "text", extra: Partial<WeeklyColumn> = {}): WeeklyColumn => ({
  key: columnKeyOf(name),
  name,
  kind,
  ...extra
});

/** Cột dùng chung các tab công việc. */
const ID = c("ID", "id", { aliases: ["Mã việc"] });
const STT = c("stt", "text", { aliases: ["STT", "TT"] });
const WO = c("wo", "text", { aliases: ["WO", "Số WO"] });
const BAT_DAU = c("bat_dau", "date", { aliases: ["Thời gian bắt đầu", "Thời hạn bắt đầu", "Ngày bắt đầu", "Bắt đầu"] });
const KET_THUC = c("ket_thuc", "date", { aliases: ["Thời hạn hoàn thành", "Thời gian hoàn thành", "Ngày hoàn thành", "Kết thúc", "Hạn"] });
const TIEN_DO = c("tien_do", "pct", { aliases: ["Mức độ hoàn thành chung", "Mức độ hoàn thành", "Tiến độ", "% hoàn thành"] });
const TINH_HINH = c("tinh_hinh", "text", { aliases: ["Tình hình thực hiện", "Tình hình"] });
const PHU_TRACH = c("phu_trach", "emp", {
  aliases: ["Đầu mối phụ trách", "Chuyên môn/ Phụ trách", "Phụ trách/ tham gia", "Nhân sự thực hiện", "Đơn vị thực hiện", "Phụ trách", "Nhân sự"]
});
const GHI_CHU = c("ghi_chu", "text", { aliases: ["Ghi chú"] });

export const WEEKLY_SECTIONS: readonly WeeklySectionSpec[] = [
  {
    key: "pm_monthly",
    tab: "1_BDDK",
    no: "1",
    title: "BDĐK trong tháng theo tổ/chuyên môn",
    idPrefix: "BD",
    main: ["to_chuyen_mon", "to"],
    columns: [
      ID,
      STT,
      c("thang", "month", { aliases: ["Tháng"] }),
      c("to_chuyen_mon", "text", { aliases: ["Hạng mục công việc", "Hạng mục"] }),
      c("ke_hoach", "num", { aliases: ["WO theo KH tháng", "Tổng số WO theo KH tháng", "WO trong tháng", "Số HM theo kế hoạch", "Kế hoạch"] }),
      c("thuc_hien", "num", { aliases: ["WO đã thực hiện trong tháng", "Tổng số WO đã thực hiện tháng", "WO thực hiện tháng", "Số HM đã thực hiện", "Thực hiện"] }),
      c("tuan", "num", { aliases: ["WO thực hiện tuần", "Tổng WO thực hiện tuần"] }),
      c("ly_do", "text", { aliases: ["Lý do"] }),
      c("to", "text", { aliases: ["Tổ chuyên môn", "Đơn vị thực hiện", "Chuyên môn"] }),
      GHI_CHU
    ]
  },
  {
    key: "pm_backlog",
    tab: "3_TonDongBDDK",
    no: "3",
    title: "Tồn đọng BDĐK",
    idPrefix: "TD",
    main: ["wo_tagname", "ly_do"],
    columns: [
      ID,
      STT,
      c("thang", "month", { aliases: ["Tháng"] }),
      c("wo_tagname", "text", { aliases: ["WO / Tagname", "WO/Tagname", "Thiết bị", "Tên thiết bị", "Hạng mục"] }),
      c("ly_do", "text", { list: "ly_do", aliases: ["Lý do tồn đọng", "Lý do"] }),
      c("huong_xu_ly", "text", { aliases: ["Hướng xử lý", "Tồn đọng đã xử lý", "Giải pháp"] }),
      PHU_TRACH,
      c("da_xu_ly", "flag", { aliases: ["Đã xử lý"] }),
      GHI_CHU
    ]
  },
  {
    key: "corrective",
    tab: "4_SCDX",
    no: "4",
    title: "Sửa chữa đột xuất",
    idPrefix: "SC",
    main: ["hang_muc_tag", "noi_dung"],
    columns: [
      ID,
      STT,
      c("hang_muc_tag", "text", { aliases: ["Hạng mục công việc", "Hạng mục", "Thiết bị"] }),
      WO,
      c("noi_dung", "text", { aliases: ["Nội dung yêu cầu thực hiện", "Tình trạng sự cố", "Nội dung yêu cầu", "Nội dung"], required: true }),
      c("nguyen_nhan", "text", { aliases: ["Nguyên nhân"] }),
      c("khu_vuc", "text", { list: "khu_vuc_{doi}", aliases: ["Khu vực", "Chuyên môn"] }),
      BAT_DAU,
      KET_THUC,
      c("ket_qua", "text", { list: "ket_qua", aliases: ["Kết quả"] }),
      TIEN_DO,
      c("tinh_hinh", "text", { aliases: ["Nội dung thực hiện xử lý", "Tình hình thực hiện", "Tình hình"] }),
      PHU_TRACH,
      GHI_CHU
    ]
  },
  {
    key: "adhoc",
    tab: "5_PhatSinh",
    no: "5",
    title: "Công việc phát sinh",
    idPrefix: "PS",
    main: ["hang_muc"],
    columns: [
      ID,
      STT,
      c("hang_muc", "text", { aliases: ["Hạng mục công việc", "Hạng mục", "Công việc"], required: true }),
      WO,
      c("noi_dung", "text", { aliases: ["Nội dung yêu cầu thực hiện", "Nội dung"] }),
      BAT_DAU,
      KET_THUC,
      TIEN_DO,
      TINH_HINH,
      PHU_TRACH,
      GHI_CHU
    ]
  },
  {
    key: "other",
    tab: "5b_Khac",
    no: "5b",
    title: "Công việc khác (họp, học tập, hội nghị)",
    idPrefix: "KH",
    main: ["noi_dung", "loai"],
    columns: [
      ID,
      STT,
      c("loai", "text", { list: "loai_khac", aliases: ["Hạng mục công việc", "Công việc", "Loại"] }),
      c("noi_dung", "text", { aliases: ["Nội dung yêu cầu thực hiện", "Nội dung thực hiện", "Nội dung"], required: true }),
      BAT_DAU,
      KET_THUC,
      TIEN_DO,
      TINH_HINH,
      PHU_TRACH,
      GHI_CHU
    ]
  },
  {
    key: "targets",
    tab: "6_KHMT",
    no: "6",
    title: "Công việc theo KHMT",
    idPrefix: "MT",
    main: ["hang_muc"],
    columns: [
      ID,
      STT,
      c("hang_muc", "text", { list: "khmt", aliases: ["Hạng mục công việc", "Hạng mục"], required: true }),
      c("noi_dung_yeu_cau", "text", { aliases: ["Nội dung yêu cầu thực hiện", "Nội dung yêu cầu", "Nội dung"] }),
      c("ke_hoach", "num", { aliases: ["Kế hoạch"] }),
      c("tich_luy", "num", { aliases: ["Tích lũy"] }),
      c("don_vi", "text", { aliases: ["Đơn vị tính"] }),
      c("thuong_xuyen", "flag", { aliases: ["Thường xuyên"] }),
      KET_THUC,
      TIEN_DO,
      TINH_HINH,
      PHU_TRACH,
      GHI_CHU
    ]
  },
  {
    key: "projects",
    tab: "7_DuAn",
    no: "7",
    title: "Dự án dài hạn, cải tiến, cải tạo, BDTT",
    idPrefix: "DA",
    main: ["ten_cong_viec"],
    columns: [
      ID,
      STT,
      c("loai", "text", { list: "loai_du_an", aliases: ["Loại"] }),
      c("ten_cong_viec", "text", { aliases: ["Hạng mục công việc", "Tên công việc", "Công việc", "Hạng mục"], required: true }),
      c("noi_dung", "text", { aliases: ["Nội dung yêu cầu thực hiện", "Nội dung"] }),
      BAT_DAU,
      c("moc", "text", { aliases: ["Thời hạn hoàn thành", "Mốc"] }),
      TIEN_DO,
      c("tien_do_chi_tiet", "pct", { aliases: ["Mức độ hoàn thành chi tiết"] }),
      c("tinh_hinh", "text", { aliases: ["Tình hình thực hiện", "Tình hình"] }),
      PHU_TRACH,
      c("len_xuong", "flag", { aliases: ["Lên Xưởng"] }),
      c("link_anh", "text", { aliases: ["Link ảnh", "Ảnh"] }),
      GHI_CHU
    ]
  },
  {
    key: "specialty",
    tab: "8_ChuyenNganh",
    no: "8",
    title: "Hệ thống chuyên ngành",
    idPrefix: "CN",
    main: ["thiet_bi"],
    columns: [
      ID,
      STT,
      c("he_thong", "text", { list: "he_thong_{doi}", aliases: ["Hệ thống", "Chuyên môn"] }),
      c("ton_dong_phat_sinh", "text", { list: "ton_dong_phat_sinh", aliases: ["Tồn đọng/Phát sinh", "Loại"] }),
      c("thiet_bi", "text", { aliases: ["Tên thiết bị", "Thiết bị", "Hạng mục"], required: true }),
      WO,
      c("tinh_trang", "text", { aliases: ["Tình trạng hỏng hóc", "Tình trạng tồn đọng", "Tình trạng tồn động", "Nội dung yêu cầu thực hiện", "Tình trạng"] }),
      c("ngay", "date", { aliases: ["Ngày tồn đọng", "Ngày tồn động", "Thời gian bắt đầu", "Từ ngày"] }),
      c("xu_ly_hien_tai", "text", { aliases: ["Tình trạng xử lý hiện tại", "Xử lý hiện tại", "Tình hình thực hiện"] }),
      c("giai_phap", "text", { aliases: ["Giải pháp thực hiện tiếp theo", "Giải pháp thực hiện", "Giải pháp"] }),
      c("du_kien", "text", { aliases: ["Ngày dự kiến hoàn thành", "Thời hạn hoàn thành", "Dự kiến"] }),
      c("mua_sam", "text", { aliases: ["Thông tin mua sắm", "Mua sắm"] }),
      TIEN_DO,
      PHU_TRACH,
      GHI_CHU
    ]
  },
  {
    key: "next_week",
    tab: "9_TuanToi",
    no: "9",
    title: "Kế hoạch tuần tới",
    idPrefix: "TT",
    main: ["noi_dung"],
    columns: [
      ID,
      STT,
      c("noi_dung", "text", { aliases: ["Hạng mục công việc", "Nội dung công việc", "Nội dung"], required: true }),
      PHU_TRACH,
      c("thoi_gian", "text", { aliases: ["Thời hạn dự kiến hoàn thành", "Thời hạn hoàn thành", "Thời gian"] }),
      c("lap_lai", "flag", { aliases: ["Lặp lại"] })
    ]
  }
];

export const INFO_TAB = "0_ThongTin";
export const YEAR_TAB = "2_LuyKeNam";
export const LIST_TAB = "DanhMuc";

/** Khóa tab 0_ThongTin (cột khoa / gia_tri). */
export const INFO_KEYS = [
  "doi",
  "tuan",
  "ngay_chot",
  "bddk_ke_hoach",
  "bddk_thuc_hien",
  "scdx_tong",
  "scdx_dat",
  "scdx_chua_dat",
  "scdx_theo_doi",
  "nhan_xet",
  "de_xuat",
  "de_xuat_len_xuong"
] as const;

/** Mọi tab web đọc (để gọi Google Sheets API một lần). */
export const WEEKLY_TABS: readonly string[] = [INFO_TAB, YEAR_TAB, ...WEEKLY_SECTIONS.map((s) => s.tab), LIST_TAB];

/** Chỉ 0_ThongTin bắt buộc. Tab mục khác không có = đội không có mục đó tuần này (cảnh báo). */
export const REQUIRED_TABS: readonly string[] = [INFO_TAB];

export const SCDX_RESULT_NOT_OK = "Chưa đạt";
export const SCDX_RESULTS_FOLLOW = ["Theo dõi", "Đang xử lý"] as const;

export const WEEKLY_DETAIL_COLUMNS: Readonly<Record<WeeklySectionKey, readonly (readonly [string, string])[]>> = {
  pm_monthly: [["month", "Tháng"], ["work_group", "Hạng mục"], ["crew", "Tổ"], ["planned", "KH"], ["done", "TH"], ["week_done", "Tuần"], ["reason", "Lý do chưa thực hiện"]],
  pm_backlog: [["month", "Tháng"], ["wo_tag", "WO / tagname"], ["reason", "Lý do"], ["action_plan", "Hướng xử lý"], ["owner", "Phụ trách"], ["resolved", "Đã xử lý"]],
  corrective: [["item_tag", "Hạng mục / tag"], ["wo", "WO"], ["content", "Sự cố / yêu cầu"], ["cause", "Nguyên nhân"], ["area", "Khu vực"], ["start_date", "Bắt đầu"], ["end_date", "Kết thúc"], ["result", "Kết quả"], ["progress", "%"], ["status_note", "Tình hình"], ["owner", "Phụ trách"], ["note", "Ghi chú"]],
  adhoc: [["item", "Hạng mục"], ["wo", "WO"], ["content", "Nội dung"], ["start_date", "Bắt đầu"], ["end_date", "Kết thúc"], ["progress", "%"], ["status_note", "Tình hình"], ["owner", "Phụ trách"], ["note", "Ghi chú"]],
  other: [["category", "Loại"], ["content", "Nội dung"], ["start_date", "Bắt đầu"], ["end_date", "Kết thúc"], ["progress", "%"], ["status_note", "Tình hình"], ["owner", "Phụ trách"]],
  targets: [["item", "Hạng mục"], ["requirement", "Yêu cầu"], ["planned", "KH"], ["accumulated", "Tích lũy"], ["unit", "Đơn vị"], ["end_date", "Thời hạn"], ["pct", "%"], ["status_note", "Tình hình"], ["owner", "Phụ trách"]],
  projects: [["category", "Loại"], ["title", "Tên công việc"], ["content", "Nội dung"], ["milestone", "Mốc"], ["progress", "%"], ["status_note", "Tình hình"], ["owner", "Phụ trách"], ["to_workshop", "Lên Xưởng"]],
  specialty: [["system", "Hệ thống"], ["origin", "Loại"], ["equipment", "Thiết bị"], ["wo", "WO"], ["condition", "Tình trạng"], ["date", "Từ ngày"], ["current_action", "Xử lý hiện tại"], ["solution", "Giải pháp"], ["expected", "Dự kiến"], ["procurement", "Mua sắm"], ["progress", "%"], ["owner", "Phụ trách"]],
  next_week: [["content", "Nội dung"], ["owner", "Phụ trách"], ["timing", "Thời gian"], ["repeat", "Lặp lại"]]
};
