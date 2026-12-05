// Danh mục cố định theo spec. Mã (key) lưu trong DB, tên hiển thị chỉ nằm ở đây,
// nên đổi tên hiển thị không cần sửa database. App iOS sau này dùng chung bộ mã này.

export const EXPENSE_CATEGORIES = [
  { code: "dien_nha", label: "Điện (nhà)" },
  { code: "wifi_nha", label: "Wifi (nhà)" },
  { code: "tro", label: "Trọ" },
  { code: "dien_tro", label: "Điện (Trọ)" },
  { code: "nuoc_tro", label: "Nước (Trọ)" },
  { code: "quan_ly_tro", label: "Quản lý (Trọ)" },
  { code: "gia_dinh", label: "Gia đình" },
  { code: "an_uong", label: "Ăn uống" },
  // Ngừng dùng: không còn trong danh sách chọn khi thêm mới,
  // giữ lại để khoản chi cũ vẫn hiện đúng tên. DB vẫn chấp nhận mã này.
  { code: "skincare", label: "Skincare", retired: true },
  { code: "khac", label: "Phát sinh" },
] as const;

/** Loại chi tiêu đã ngừng dùng: ẩn khỏi danh sách chọn, trừ khi đang sửa đúng khoản đó. */
export function isRetiredCategory(code: string): boolean {
  return EXPENSE_CATEGORIES.some((c) => c.code === code && "retired" in c);
}

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]["code"];
export const OTHER_CATEGORY: ExpenseCategory = "khac";

export const INCOME_SOURCES = [
  { code: "luong", label: "Lương" },
  { code: "freelance", label: "Freelance" },
  { code: "cashback", label: "Cashback" },
  { code: "khac", label: "Khác" },
] as const;

export type IncomeSource = (typeof INCOME_SOURCES)[number]["code"];

const categoryLabels = new Map<string, string>(
  EXPENSE_CATEGORIES.map((c) => [c.code, c.label]),
);
const sourceLabels = new Map<string, string>(
  INCOME_SOURCES.map((s) => [s.code, s.label]),
);

export function categoryLabel(code: string): string {
  return categoryLabels.get(code) ?? code;
}

export function sourceLabel(code: string): string {
  return sourceLabels.get(code) ?? code;
}

/**
 * Ví được phép nhận của từng nguồn thu (null = ví nào cũng được).
 * DB cũng chặn quy tắc này (trigger incomes_check_wallet_rule).
 */
const INCOME_WALLET_RULE: Record<IncomeSource, "spending" | "saving" | null> = {
  luong: "spending",
  cashback: "spending",
  freelance: "saving",
  khac: null,
};

export function incomeAllowsWallet(
  source: IncomeSource,
  kind: "spending" | "saving",
): boolean {
  const required = INCOME_WALLET_RULE[source];
  return required === null || required === kind;
}

/** Tên thu nhập trong lịch sử: nguồn "Khác" kèm ghi chú trong ngoặc, ví dụ "Khác (Bán đồ cũ)". */
export function incomeDisplayName(i: { source: string; note: string }): string {
  const label = sourceLabel(i.source);
  return i.source === "khac" && i.note.trim()
    ? `${label} (${i.note.trim()})`
    : label;
}

/**
 * Tên hiển thị trong cột "Tên chi tiêu".
 * Theo spec: nếu là "Phát sinh" (mã khac) thì hiển thị chi tiết chi tiêu.
 */
export function expenseDisplayName(e: {
  category: string;
  detail: string;
}): string {
  if (e.category === OTHER_CATEGORY)
    return e.detail.trim() || categoryLabel(e.category);
  return categoryLabel(e.category);
}
