// ---------- Tiền (VND, số nguyên) ----------
const vnd = new Intl.NumberFormat("vi-VN");

/** 1250000 -> "1.250.000 ₫" */
export function formatMoney(amount: number): string {
  return `${vnd.format(Math.round(amount))} ₫`;
}

/** Chuỗi người dùng gõ -> số nguyên (bỏ mọi ký tự không phải số). */
export function parseAmount(input: string): number {
  const digits = input.replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}

/** Hiển thị trong ô nhập: 1250000 -> "1.250.000" */
export function formatAmountInput(amount: number): string {
  return amount ? vnd.format(amount) : "";
}

export const MAX_AMOUNT = 999_999_999_999;

// ---------- Kỳ tháng ----------
/**
 * Một "tháng" chi tiêu là kỳ từ ngày 10 tháng đó đến hết ngày 09 tháng sau.
 * Ví dụ "Tháng 12/2026" = 10/12/2026 → 09/01/2027.
 */
export const CYCLE_START_DAY = 10;

export interface Month {
  year: number;
  /** 0–11: tháng bắt đầu kỳ */
  month: number;
}

/** Kỳ chứa ngày d: trước ngày 10 thì thuộc kỳ của tháng trước. */
export function monthOf(d: Date): Month {
  const start =
    d.getDate() >= CYCLE_START_DAY
      ? d
      : new Date(d.getFullYear(), d.getMonth() - 1, 1);
  return { year: start.getFullYear(), month: start.getMonth() };
}

/** Kỳ đang diễn ra. */
export function currentMonth(): Month {
  return monthOf(new Date());
}

/** Kỳ xa nhất bộ lọc cho xem: 2 kỳ sau kỳ hiện tại (chi tiêu trả sau tối đa 2 kỳ). */
export function latestMonth(): Month {
  return shiftMonth(currentMonth(), 2);
}

/** Khoảng [from, to) của kỳ theo giờ địa phương: 00:00 ngày 10 → 00:00 ngày 10 tháng sau. */
export function monthRange(m: Month): { from: Date; to: Date } {
  return {
    from: new Date(m.year, m.month, CYCLE_START_DAY),
    to: new Date(m.year, m.month + 1, CYCLE_START_DAY),
  };
}

/** Ngày cuối cùng của kỳ (ngày 09 tháng sau), 00:00 giờ địa phương. */
export function lastDayOf(m: Month): Date {
  const { to } = monthRange(m);
  return new Date(to.getFullYear(), to.getMonth(), to.getDate() - 1);
}

/** Ngày đầu và ngày cuối của kỳ: { first: "10/12/2026", last: "09/01/2027" } */
export function cycleDates(m: Month): { first: string; last: string } {
  return {
    first: formatDate(monthRange(m).from.toISOString()),
    last: formatDate(lastDayOf(m).toISOString()),
  };
}

/** Giá trị cột period_month trong DB: "2026-12-01" */
export function monthKey(m: Month): string {
  return `${m.year}-${String(m.month + 1).padStart(2, "0")}-01`;
}

export function parseMonthKey(key: string): Month {
  const [y, m] = key.split("-").map(Number);
  return { year: y, month: m - 1 };
}

export function shiftMonth(m: Month, delta: number): Month {
  const d = new Date(m.year, m.month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

export function isSameMonth(a: Month, b: Month): boolean {
  return a.year === b.year && a.month === b.month;
}

export function monthLabel(m: Month): string {
  return `Tháng ${m.month + 1}/${m.year}`;
}

/** Giá trị cho <input type="month">: "2026-12" */
export function monthInputValue(m: Month): string {
  return `${m.year}-${String(m.month + 1).padStart(2, "0")}`;
}

export function parseMonthInput(value: string): Month | null {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]) - 1 };
}

// ---------- Ngày ----------
/** "04/12/2026" */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** "2026-12-04" theo giờ địa phương (cho <input type="date">). */
export function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Ngày từ <input type="date"> + giờ của mốc cũ -> ISO. */
export function dateInputToIso(dateKey: string, keepTimeFrom: Date): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const t = keepTimeFrom;
  return new Date(
    y,
    m - 1,
    d,
    t.getHours(),
    t.getMinutes(),
    t.getSeconds(),
  ).toISOString();
}

// ---------- UUID ----------
/** crypto.randomUUID chỉ có trong secure context (https/localhost); dự phòng khi test qua IP LAN. */
export function newId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
