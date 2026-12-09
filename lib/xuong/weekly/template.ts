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
  /** Khóa trong dữ liệu đã đọc (giữ ổn định cho phần tính số, giao diện, snapshot). */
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

export type WeeklySectionKey =
  | "bddk"
  | "ton_dong"
  | "scdx"
  | "phat_sinh"
  | "khac"
  | "khmt"
  | "du_an"
  | "chuyen_nganh"
  | "tuan_toi";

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

const c = (name: string, kind: WeeklyColumnKind = "text", extra: Partial<WeeklyColumn> = {}): WeeklyColumn => ({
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
    key: "bddk",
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
    key: "ton_dong",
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
    key: "scdx",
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
    key: "phat_sinh",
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
    key: "khac",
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
    key: "khmt",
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
    key: "du_an",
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
    key: "chuyen_nganh",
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
    key: "tuan_toi",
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
