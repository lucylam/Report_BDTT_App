/**
 * Mẫu Google Sheet chung báo cáo tuần đội (docs/06 mục 6, reference/mau-bao-cao-tuan-doi.xlsx).
 * Tên tab bắt đầu bằng số và tên cột hàng 1 là hợp đồng với đội: KHÔNG đổi ở đây nếu mẫu chưa đổi.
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
  readonly name: string;
  readonly kind: WeeklyColumnKind;
  /** Cột DanhMuc để kiểm giá trị; `{doi}` thay bằng mã đội. */
  readonly list?: string;
  /** Bắt buộc có giá trị (ngoài ID). */
  readonly required?: boolean;
}

export type WeeklySectionKey =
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
}

const c = (name: string, kind: WeeklyColumnKind = "text", extra: Partial<WeeklyColumn> = {}): WeeklyColumn => ({
  name,
  kind,
  ...extra
});

export const WEEKLY_SECTIONS: readonly WeeklySectionSpec[] = [
  {
    key: "ton_dong",
    tab: "3_TonDongBDDK",
    no: "3",
    title: "Tồn đọng BDĐK",
    columns: [c("ID", "id"), c("thang", "month"), c("wo_tagname", "text", { required: true }), c("ly_do", "text", { list: "ly_do" }), c("huong_xu_ly"), c("phu_trach", "emp"), c("da_xu_ly", "flag")]
  },
  {
    key: "scdx",
    tab: "4_SCDX",
    no: "4",
    title: "Sửa chữa đột xuất",
    columns: [c("ID", "id"), c("hang_muc_tag"), c("wo"), c("noi_dung", "text", { required: true }), c("khu_vuc", "text", { list: "khu_vuc_{doi}" }), c("bat_dau", "date"), c("ket_thuc", "date"), c("ket_qua", "text", { list: "ket_qua" }), c("tien_do", "pct"), c("tinh_hinh"), c("phu_trach", "emp")]
  },
  {
    key: "phat_sinh",
    tab: "5_PhatSinh",
    no: "5",
    title: "Công việc phát sinh",
    columns: [c("ID", "id"), c("hang_muc", "text", { required: true }), c("wo"), c("noi_dung"), c("bat_dau", "date"), c("ket_thuc", "date"), c("tien_do", "pct"), c("tinh_hinh"), c("phu_trach", "emp")]
  },
  {
    key: "khac",
    tab: "5b_Khac",
    no: "5b",
    title: "Công việc khác (họp, học tập, hội nghị)",
    columns: [c("ID", "id"), c("loai", "text", { list: "loai_khac" }), c("noi_dung", "text", { required: true }), c("bat_dau", "date"), c("ket_thuc", "date"), c("tien_do", "pct"), c("tinh_hinh")]
  },
  {
    key: "khmt",
    tab: "6_KHMT",
    no: "6",
    title: "Công việc theo KHMT",
    columns: [c("ID", "id"), c("hang_muc", "text", { list: "khmt", required: true }), c("noi_dung_yeu_cau"), c("ke_hoach", "num"), c("tich_luy", "num"), c("don_vi"), c("thuong_xuyen", "flag"), c("tinh_hinh"), c("phu_trach", "emp")]
  },
  {
    key: "du_an",
    tab: "7_DuAn",
    no: "7",
    title: "Dự án dài hạn, cải tiến, cải tạo, BDTT",
    columns: [c("ID", "id"), c("loai", "text", { list: "loai_du_an" }), c("ten_cong_viec", "text", { required: true }), c("moc"), c("tien_do", "pct"), c("tinh_hinh"), c("phu_trach", "emp"), c("len_xuong", "flag"), c("link_anh")]
  },
  {
    key: "chuyen_nganh",
    tab: "8_ChuyenNganh",
    no: "8",
    title: "Hệ thống chuyên ngành",
    columns: [c("ID", "id"), c("he_thong", "text", { list: "he_thong_{doi}" }), c("ton_dong_phat_sinh", "text", { list: "ton_dong_phat_sinh" }), c("thiet_bi", "text", { required: true }), c("wo"), c("tinh_trang"), c("ngay", "date"), c("xu_ly_hien_tai"), c("giai_phap"), c("du_kien"), c("mua_sam"), c("tien_do", "pct"), c("phu_trach", "emp")]
  },
  {
    key: "tuan_toi",
    tab: "9_TuanToi",
    no: "9",
    title: "Kế hoạch tuần tới",
    // phu_trach ở mục 9 được ghi tên đội/nhóm (báo cáo gốc), nên nhận chữ tự do.
    columns: [c("ID", "id"), c("noi_dung", "text", { required: true }), c("phu_trach"), c("thoi_gian"), c("lap_lai", "flag")]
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

/** Tab không có trong sheet thì báo lỗi chặn (thiếu tab), trừ DanhMuc (không có thì bỏ kiểm danh mục). */
export const REQUIRED_TABS: readonly string[] = [INFO_TAB, YEAR_TAB, ...WEEKLY_SECTIONS.map((s) => s.tab)];

export const SCDX_RESULT_NOT_OK = "Chưa đạt";
export const SCDX_RESULTS_FOLLOW = ["Theo dõi", "Đang xử lý"] as const;
