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
  /** Khóa tiếng Anh lưu trong wr_reports.data/snapshot (docs/13). */
  readonly key: string;
  /** Tên cột ở hàng 1 của sheet (hợp đồng với Đội, không đổi). */
  readonly name: string;
  readonly kind: WeeklyColumnKind;
  /** Cột DanhMuc để kiểm giá trị; `{doi}` thay bằng mã đội. */
  readonly list?: string;
  /** Bắt buộc có giá trị (ngoài ID). */
  readonly required?: boolean;
}

/** Khóa mục lưu trong JSON (tiếng Anh, docs/13); tên tab sheet giữ nguyên. */
export type WeeklySectionKey =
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
}

/** Tên cột sheet → khóa lưu trữ tiếng Anh. */
export const WEEKLY_COLUMN_KEYS: Readonly<Record<string, string>> = {
  thang: "month",
  wo_tagname: "wo_tag",
  ly_do: "reason",
  huong_xu_ly: "action_plan",
  phu_trach: "owner",
  da_xu_ly: "resolved",
  hang_muc_tag: "item_tag",
  wo: "wo",
  noi_dung: "content",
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
  lap_lai: "repeat"
};

const c = (name: string, kind: WeeklyColumnKind = "text", extra: Partial<WeeklyColumn> = {}): WeeklyColumn => ({
  key: name === "ID" ? "id" : WEEKLY_COLUMN_KEYS[name] ?? name,
  name,
  kind,
  ...extra
});

export const WEEKLY_SECTIONS: readonly WeeklySectionSpec[] = [
  {
    key: "pm_backlog",
    tab: "3_TonDongBDDK",
    no: "3",
    title: "Tồn đọng BDĐK",
    columns: [c("ID", "id"), c("thang", "month"), c("wo_tagname", "text", { required: true }), c("ly_do", "text", { list: "ly_do" }), c("huong_xu_ly"), c("phu_trach", "emp"), c("da_xu_ly", "flag")]
  },
  {
    key: "corrective",
    tab: "4_SCDX",
    no: "4",
    title: "Sửa chữa đột xuất",
    columns: [c("ID", "id"), c("hang_muc_tag"), c("wo"), c("noi_dung", "text", { required: true }), c("khu_vuc", "text", { list: "khu_vuc_{doi}" }), c("bat_dau", "date"), c("ket_thuc", "date"), c("ket_qua", "text", { list: "ket_qua" }), c("tien_do", "pct"), c("tinh_hinh"), c("phu_trach", "emp")]
  },
  {
    key: "adhoc",
    tab: "5_PhatSinh",
    no: "5",
    title: "Công việc phát sinh",
    columns: [c("ID", "id"), c("hang_muc", "text", { required: true }), c("wo"), c("noi_dung"), c("bat_dau", "date"), c("ket_thuc", "date"), c("tien_do", "pct"), c("tinh_hinh"), c("phu_trach", "emp")]
  },
  {
    key: "other",
    tab: "5b_Khac",
    no: "5b",
    title: "Công việc khác (họp, học tập, hội nghị)",
    columns: [c("ID", "id"), c("loai", "text", { list: "loai_khac" }), c("noi_dung", "text", { required: true }), c("bat_dau", "date"), c("ket_thuc", "date"), c("tien_do", "pct"), c("tinh_hinh")]
  },
  {
    key: "targets",
    tab: "6_KHMT",
    no: "6",
    title: "Công việc theo KHMT",
    columns: [c("ID", "id"), c("hang_muc", "text", { list: "khmt", required: true }), c("noi_dung_yeu_cau"), c("ke_hoach", "num"), c("tich_luy", "num"), c("don_vi"), c("thuong_xuyen", "flag"), c("tinh_hinh"), c("phu_trach", "emp")]
  },
  {
    key: "projects",
    tab: "7_DuAn",
    no: "7",
    title: "Dự án dài hạn, cải tiến, cải tạo, BDTT",
    columns: [c("ID", "id"), c("loai", "text", { list: "loai_du_an" }), c("ten_cong_viec", "text", { required: true }), c("moc"), c("tien_do", "pct"), c("tinh_hinh"), c("phu_trach", "emp"), c("len_xuong", "flag"), c("link_anh")]
  },
  {
    key: "specialty",
    tab: "8_ChuyenNganh",
    no: "8",
    title: "Hệ thống chuyên ngành",
    columns: [c("ID", "id"), c("he_thong", "text", { list: "he_thong_{doi}" }), c("ton_dong_phat_sinh", "text", { list: "ton_dong_phat_sinh" }), c("thiet_bi", "text", { required: true }), c("wo"), c("tinh_trang"), c("ngay", "date"), c("xu_ly_hien_tai"), c("giai_phap"), c("du_kien"), c("mua_sam"), c("tien_do", "pct"), c("phu_trach", "emp")]
  },
  {
    key: "next_week",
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
