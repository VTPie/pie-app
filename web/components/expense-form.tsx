"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  EXPENSE_CATEGORIES,
  isRetiredCategory,
  OTHER_CATEGORY,
  type ExpenseCategory,
} from "@/lib/catalog";
import {
  cycleDates,
  dateInputToIso,
  formatDate,
  localDateKey,
  parseMonthKey,
  monthLabel,
  monthOf,
  shiftMonth,
  type Month,
} from "@/lib/format";
import { useAddExpense, useUpdateExpense } from "@/lib/queries";
import type { Expense } from "@/lib/supabase";
import {
  Button,
  ErrorText,
  MoneyInput,
  SelectField,
  Sheet,
  TextField,
} from "./ui";

/**
 * Thêm chi tiêu (editing = null) hoặc sửa chi tiêu đã có.
 * Thêm mới: ngày chi là ngày hiện tại (theo spec). Khi sửa thì đổi được ngày,
 * phòng trường hợp ghi nhầm.
 * Chọn được tính vào kỳ của ngày chi hoặc kỳ sau (xài thẻ tín dụng, trả sau).
 */
export function ExpenseSheet({
  open,
  editing,
  spendingWalletId,
  onClose,
}: {
  open: boolean;
  editing: Expense | null;
  spendingWalletId: string | undefined;
  onClose: () => void;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? "Sửa chi tiêu" : "Thêm chi tiêu"}
    >
      <ExpenseForm
        editing={editing}
        spendingWalletId={spendingWalletId}
        onDone={onClose}
      />
    </Sheet>
  );
}

function ExpenseForm({
  editing,
  spendingWalletId,
  onDone,
}: {
  editing: Expense | null;
  spendingWalletId: string | undefined;
  onDone: () => void;
}) {
  const add = useAddExpense();
  const update = useUpdateExpense();
  const mutation = editing ? update : add;

  const [category, setCategory] = useState<ExpenseCategory | "">(
    (editing?.category as ExpenseCategory) ?? "",
  );
  const [detail, setDetail] = useState(editing?.detail ?? "");
  const [amount, setAmount] = useState(editing?.amount ?? 0);
  const [date, setDate] = useState(() =>
    localDateKey(editing ? new Date(editing.spent_at) : new Date()),
  );
  // Số kỳ trả sau: 0 = kỳ của ngày chi, 1–2 = tính vào kỳ sau (xài thẻ tín dụng).
  const [deferBy, setDeferBy] = useState(() =>
    editing
      ? Math.min(
          MAX_DEFER,
          Math.max(
            0,
            monthsBetween(
              monthOf(new Date(editing.spent_at)),
              parseMonthKey(editing.period_month),
            ),
          ),
        )
      : 0,
  );
  const [error, setError] = useState<string | null>(null);
  const detailRef = useRef<HTMLInputElement>(null);
  const isOther = category === OTHER_CATEGORY;
  const [y, m, d] = date.split("-").map(Number);
  const basePeriod = monthOf(date ? new Date(y, m - 1, d) : new Date());
  const period = shiftMonth(basePeriod, deferBy);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!category) return setError("Chọn loại chi tiêu.");
    if (isOther && !detail.trim()) {
      detailRef.current?.focus();
      return setError("Nhập chi tiết cho chi tiêu “Phát sinh”.");
    }
    if (amount <= 0) return setError("Nhập số tiền lớn hơn 0.");

    try {
      if (editing) {
        await update.mutateAsync({
          id: editing.id,
          category,
          detail,
          amount,
          spentAt: dateInputToIso(date, new Date(editing.spent_at)),
          period,
        });
      } else {
        if (!spendingWalletId)
          return setError("Chưa tải được Ví chi tiêu, thử lại sau.");
        await add.mutateAsync({
          walletId: spendingWalletId,
          category,
          detail,
          amount,
          period,
        });
      }
      onDone();
    } catch {
      /* lỗi hiển thị qua mutation.error */
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <SelectField
        label="Loại chi tiêu"
        value={category}
        required
        onChange={(e) => {
          setCategory(e.target.value as ExpenseCategory);
          setError(null);
        }}
      >
        <option value="" disabled>
          Chọn loại chi tiêu…
        </option>
        {EXPENSE_CATEGORIES.filter(
          (c) => !isRetiredCategory(c.code) || c.code === editing?.category,
        ).map((c) => (
          <option key={c.code} value={c.code}>
            {c.label}
          </option>
        ))}
      </SelectField>

      {isOther && (
        <TextField
          label="Chi tiết chi tiêu"
          value={detail}
          onChange={setDetail}
          placeholder="Ví dụ: Cắt tóc, mua sách…"
          required
          inputRef={detailRef}
        />
      )}

      <MoneyInput label="Số tiền" value={amount} onChange={setAmount} />

      {editing ? (
        <TextField
          label="Ngày chi"
          type="date"
          value={date}
          max={localDateKey(new Date())}
          onChange={setDate}
          required
        />
      ) : (
        <p className="text-sm text-muted">
          Ngày chi: hôm nay, {formatDate(new Date().toISOString())}
        </p>
      )}

      <PeriodPicker base={basePeriod} deferBy={deferBy} onChange={setDeferBy} />

      <ErrorText error={error ?? mutation.error} />

      <Button
        type="submit"
        className="h-12 text-base"
        loading={mutation.isPending}
      >
        {editing ? "Lưu thay đổi" : "Thêm chi tiêu"}
      </Button>
    </form>
  );
}

/** Trả sau tối đa bao nhiêu kỳ. */
const MAX_DEFER = 2;

/** Số tháng từ kỳ a đến kỳ b (b sau a thì dương). */
function monthsBetween(a: Month, b: Month): number {
  return (b.year - a.year) * 12 + (b.month - a.month);
}

/** Chọn kỳ tính chi tiêu: kỳ của ngày chi, hoặc 1–2 kỳ sau (trả sau). */
function PeriodPicker({
  base,
  deferBy,
  onChange,
}: {
  base: Month;
  deferBy: number;
  onChange: (deferBy: number) => void;
}) {
  const options = Array.from({ length: MAX_DEFER + 1 }, (_, n) => ({
    value: n,
    period: shiftMonth(base, n),
    hint: n === 0 ? "Theo ngày chi" : n === 1 ? "Trả sau" : `Trả sau ${n} kỳ`,
  }));
  const range = cycleDates(shiftMonth(base, deferBy));
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium text-muted">Tính vào kỳ</span>
      <div role="radiogroup" className="grid grid-cols-3 gap-2">
        {options.map((o) => {
          const active = o.value === deferBy;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              className={`rounded-xl border px-2.5 py-2 text-left ${
                active
                  ? "border-primary bg-primary/10"
                  : "border-border bg-surface hover:bg-surface-2"
              }`}
            >
              {/* 3 ô trên điện thoại: bỏ chữ "Tháng" cho vừa, đọc đủ qua aria-label */}
              <span
                className="tabular block font-semibold whitespace-nowrap"
                aria-label={monthLabel(o.period)}
              >
                {o.period.month + 1}/{o.period.year}
              </span>
              <span className="block text-xs text-muted">{o.hint}</span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted">
        Tính từ {range.first} đến {range.last}
      </p>
    </div>
  );
}
