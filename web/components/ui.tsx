"use client";

import { ChevronLeft, ChevronRight, LoaderCircle, X } from "lucide-react";
import {
  useEffect,
  useId,
  type ButtonHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
} from "react";
import {
  latestMonth,
  formatAmountInput,
  isSameMonth,
  MAX_AMOUNT,
  monthInputValue,
  monthLabel,
  parseAmount,
  parseMonthInput,
  shiftMonth,
  type Month,
} from "@/lib/format";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-border bg-surface p-4 ${className}`}
    >
      {children}
    </section>
  );
}

type Variant = "primary" | "secondary" | "danger" | "ghost";

export function Button({
  variant = "primary",
  loading,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  loading?: boolean;
}) {
  const styles: Record<Variant, string> = {
    primary: "bg-primary text-primary-fg hover:opacity-90",
    secondary: "bg-surface-2 text-fg hover:bg-border",
    danger: "bg-danger text-white hover:opacity-90",
    ghost: "bg-transparent text-fg hover:bg-surface-2",
  };
  return (
    <button
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 font-medium transition disabled:opacity-50 ${styles[variant]} ${className}`}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading && (
        <LoaderCircle size={18} className="animate-spin" aria-hidden />
      )}
      {children}
    </button>
  );
}

export function Spinner({ label = "Đang tải…" }: { label?: string }) {
  return (
    <div
      className="flex items-center justify-center gap-2 py-8 text-muted"
      role="status"
    >
      <LoaderCircle size={20} className="animate-spin" aria-hidden />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof Error ? error.message : String(error);
  return (
    <p
      className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger"
      role="alert"
    >
      {message}
    </p>
  );
}

/** Bảng trượt từ dưới lên trên điện thoại, hộp thoại giữa màn hình trên máy tính. */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center md:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        className="absolute inset-0 bg-black/40"
        aria-label="Đóng"
        onClick={onClose}
      />
      <div className="pb-safe relative max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-surface md:max-w-md md:rounded-3xl">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-surface px-5 pt-4 pb-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-2 text-muted"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>
        <div className="px-5 pb-5">{children}</div>
      </div>
    </div>
  );
}

/** Ô nhập số tiền: tự thêm dấu chấm hàng nghìn, bàn phím số trên điện thoại. */
export function MoneyInput({
  label,
  value,
  onChange,
  inputRef,
  autoFocus,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  inputRef?: Ref<HTMLInputElement>;
  autoFocus?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-muted">
        {label}
      </label>
      <div className="flex h-14 items-center gap-2 rounded-xl border border-border bg-surface px-4 focus-within:border-primary">
        <input
          id={id}
          ref={inputRef}
          autoFocus={autoFocus}
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          value={formatAmountInput(value)}
          onChange={(e) =>
            onChange(Math.min(parseAmount(e.target.value), MAX_AMOUNT))
          }
          className="tabular w-full bg-transparent text-2xl font-semibold outline-none placeholder:text-muted/50"
          style={{ fontSize: "1.5rem" }}
        />
        <span className="text-lg font-semibold text-muted">₫</span>
      </div>
    </div>
  );
}

export function SelectField({
  label,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-muted">
        {label}
      </label>
      <select
        id={id}
        className="h-12 rounded-xl border border-border bg-surface px-3 text-fg outline-none focus:border-primary"
        {...props}
      >
        {children}
      </select>
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  required,
  maxLength = 200,
  inputRef,
  type = "text",
  max,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  maxLength?: number;
  inputRef?: Ref<HTMLInputElement>;
  type?: "text" | "date";
  max?: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-muted">
        {label}
      </label>
      <input
        id={id}
        ref={inputRef}
        type={type}
        value={value}
        max={max}
        required={required}
        maxLength={type === "text" ? maxLength : undefined}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 rounded-xl border border-border bg-surface px-3 text-fg outline-none focus:border-primary"
      />
    </div>
  );
}

/** Chọn tháng: nút trước/sau + ô chọn tháng (để nhảy nhanh tới tháng bất kỳ). */
export function MonthFilter({
  value,
  onChange,
}: {
  value: Month;
  onChange: (m: Month) => void;
}) {
  const latest = latestMonth();
  const atLatest = isSameMonth(value, latest);
  return (
    <div className="flex items-center gap-1">
      <button
        className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-surface-2"
        onClick={() => onChange(shiftMonth(value, -1))}
        aria-label="Tháng trước"
      >
        <ChevronLeft size={20} />
      </button>
      <label className="relative">
        <span className="sr-only">Chọn tháng</span>
        <span className="pointer-events-none block min-w-32 rounded-lg px-2 py-1 text-center font-semibold">
          {monthLabel(value)}
        </span>
        <input
          type="month"
          value={monthInputValue(value)}
          max={monthInputValue(latest)}
          onChange={(e) => {
            const m = parseMonthInput(e.target.value);
            if (m)
              onChange(
                m.year * 12 + m.month > latest.year * 12 + latest.month
                  ? latest
                  : m,
              );
          }}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
      <button
        className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-surface-2 disabled:opacity-30"
        onClick={() => onChange(shiftMonth(value, 1))}
        disabled={atLatest}
        aria-label="Tháng sau"
      >
        <ChevronRight size={20} />
      </button>
    </div>
  );
}

/** Hộp xác nhận trước khi xóa. */
export function ConfirmSheet({
  open,
  title,
  message,
  confirmLabel = "Xóa",
  loading,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  loading?: boolean;
  error?: unknown;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="flex flex-col gap-4">
        <div className="text-sm text-muted">{message}</div>
        <ErrorText error={error} />
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Hủy
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
