"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  EXPENSE_CATEGORIES,
  OTHER_CATEGORY,
  type ExpenseCategory,
} from "@/lib/catalog";
import {
  cycleDates,
  dateInputToIso,
  formatDate,
  localDateKey,
  monthKey,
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
  // Trả sau = tính vào kỳ kế tiếp kỳ của ngày chi.
  const [deferred, setDeferred] = useState(() =>
    editing
      ? editing.period_month !== monthKey(monthOf(new Date(editing.spent_at)))
      : false,
  );
  const [error, setError] = useState<string | null>(null);
  const detailRef = useRef<HTMLInputElement>(null);
  const isOther = category === OTHER_CATEGORY;
  const [y, m, d] = date.split("-").map(Number);
  const basePeriod = monthOf(date ? new Date(y, m - 1, d) : new Date());
  const period = deferred ? shiftMonth(basePeriod, 1) : basePeriod;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!category) return setError("Chọn loại chi tiêu.");
    if (isOther && !detail.trim()) {
      detailRef.current?.focus();
      return setError("Nhập chi tiết cho chi tiêu “Khác”.");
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
        {EXPENSE_CATEGORIES.map((c) => (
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

      <PeriodPicker
        base={basePeriod}
        deferred={deferred}
        onChange={setDeferred}
      />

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

/** Chọn kỳ tính chi tiêu: kỳ của ngày chi, hoặc kỳ sau (trả sau). */
function PeriodPicker({
  base,
  deferred,
  onChange,
}: {
  base: Month;
  deferred: boolean;
  onChange: (deferred: boolean) => void;
}) {
  const options = [
    { value: false, period: base, hint: "Kỳ của ngày chi" },
    { value: true, period: shiftMonth(base, 1), hint: "Trả sau" },
  ];
  const chosen = deferred ? options[1].period : base;
  const range = cycleDates(chosen);
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium text-muted">Tính vào kỳ</span>
      <div role="radiogroup" className="grid grid-cols-2 gap-2">
        {options.map((o) => {
          const active = o.value === deferred;
          return (
            <button
              key={String(o.value)}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              className={`rounded-xl border px-3 py-2 text-left ${
                active
                  ? "border-primary bg-primary/10"
                  : "border-border bg-surface hover:bg-surface-2"
              }`}
            >
              <span className="block font-semibold">
                {monthLabel(o.period)}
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
