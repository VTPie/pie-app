"use client";

import { useState, type FormEvent } from "react";
import {
  INCOME_SOURCES,
  incomeAllowsWallet,
  sourceLabel,
  type IncomeSource,
} from "@/lib/catalog";
import {
  cycleDates,
  dateInputToIso,
  formatMoney,
  localDateKey,
  monthLabel,
  monthOf,
} from "@/lib/format";
import { useAddIncome, useUpdateIncome } from "@/lib/queries";
import type { Income, WalletBalance, WalletKind } from "@/lib/supabase";
import {
  Button,
  ErrorText,
  MoneyInput,
  SelectField,
  Sheet,
  TextField,
} from "./ui";

/**
 * Thêm thu nhập (editing = null) hoặc sửa thu nhập đã có.
 * Ngày nhận không được sau hôm nay. Ghi chú chỉ dùng cho nguồn "Khác".
 */
export function IncomeSheet({
  open,
  wallets,
  editing = null,
  defaultKind = "spending",
  onClose,
}: {
  open: boolean;
  wallets: WalletBalance[];
  editing?: Income | null;
  /** Ví được chọn sẵn khi thêm mới. */
  defaultKind?: WalletKind;
  onClose: () => void;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? "Sửa thu nhập" : "Thêm thu nhập"}
    >
      <IncomeForm
        wallets={wallets}
        editing={editing}
        defaultKind={defaultKind}
        onDone={onClose}
      />
    </Sheet>
  );
}

function IncomeForm({
  wallets,
  editing,
  defaultKind,
  onDone,
}: {
  wallets: WalletBalance[];
  editing: Income | null;
  defaultKind: WalletKind;
  onDone: () => void;
}) {
  const add = useAddIncome();
  const update = useUpdateIncome();
  const mutation = editing ? update : add;

  const defaultWallet =
    wallets.find((w) => w.kind === defaultKind) ?? wallets[0];
  const [walletId, setWalletId] = useState(
    editing?.wallet_id ?? defaultWallet?.id ?? "",
  );
  // Nguồn mặc định khớp với ví đang xem: Ví tiết kiệm → Freelance, Ví chi tiêu → Lương.
  const [source, setSource] = useState<IncomeSource>(
    (editing?.source as IncomeSource) ??
      (defaultKind === "saving" ? "freelance" : "luong"),
  );
  const wallet = wallets.find((w) => w.id === walletId);
  const allowedWallets = wallets.filter((w) =>
    incomeAllowsWallet(source, w.kind),
  );

  /** Đổi nguồn: nếu ví đang chọn không hợp lệ thì chuyển sang ví hợp lệ. */
  function changeSource(next: IncomeSource) {
    setSource(next);
    setError(null);
    if (wallet && !incomeAllowsWallet(next, wallet.kind)) {
      const fallback = wallets.find((w) => incomeAllowsWallet(next, w.kind));
      if (fallback) setWalletId(fallback.id);
    }
  }
  const [note, setNote] = useState(editing?.note ?? "");
  const [amount, setAmount] = useState(editing?.amount ?? 0);
  const [maxDate] = useState(() => localDateKey(new Date()));
  const [date, setDate] = useState(() =>
    localDateKey(editing ? new Date(editing.received_at) : new Date()),
  );
  const [error, setError] = useState<string | null>(null);
  const [y, m, d] = date.split("-").map(Number);
  const period = date ? monthOf(new Date(y, m - 1, d)) : null;
  const isOther = source === "khac";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!walletId) return setError("Chọn ví nhận tiền.");
    if (wallet && !incomeAllowsWallet(source, wallet.kind))
      return setError(
        `${sourceLabel(source)} không được cộng vào ${wallet.name}.`,
      );
    if (amount <= 0) return setError("Nhập số tiền lớn hơn 0.");
    if (!date) return setError("Chọn ngày nhận tiền.");
    if (date > maxDate) return setError("Ngày nhận không được sau hôm nay.");
    const input = {
      walletId,
      source,
      note: isOther ? note : "",
      amount,
      // Giữ giờ cũ khi sửa, giờ hiện tại khi thêm mới.
      receivedAt: dateInputToIso(
        date,
        editing ? new Date(editing.received_at) : new Date(),
      ),
    };
    try {
      if (editing) await update.mutateAsync({ id: editing.id, ...input });
      else await add.mutateAsync(input);
      onDone();
    } catch {
      /* lỗi hiển thị qua mutation.error */
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <SelectField
        label="Nguồn tiền"
        value={source}
        onChange={(e) => changeSource(e.target.value as IncomeSource)}
      >
        {INCOME_SOURCES.map((s) => (
          <option key={s.code} value={s.code}>
            {s.label}
          </option>
        ))}
      </SelectField>

      {isOther && (
        <TextField
          label="Ghi chú"
          value={note}
          onChange={setNote}
          placeholder="Ví dụ: Bán đồ cũ"
        />
      )}

      <MoneyInput
        label="Số tiền"
        value={amount}
        onChange={setAmount}
        autoFocus={!editing}
      />

      <SelectField
        label="Cộng vào ví"
        value={walletId}
        onChange={(e) => setWalletId(e.target.value)}
      >
        {wallets.map((w) => (
          <option
            key={w.id}
            value={w.id}
            disabled={!incomeAllowsWallet(source, w.kind)}
          >
            {w.name} (đang có {formatMoney(w.balance)})
          </option>
        ))}
      </SelectField>
      {allowedWallets.length === 1 && (
        <p className="-mt-3 text-xs text-muted">
          {sourceLabel(source)} chỉ được cộng vào {allowedWallets[0].name}.
        </p>
      )}

      <div className="flex flex-col gap-1">
        <TextField
          label="Ngày nhận"
          type="date"
          value={date}
          onChange={setDate}
          max={maxDate}
          required
        />
        {period && (
          <p className="text-xs text-muted">
            Tính vào {monthLabel(period).toLowerCase()} (
            {cycleDates(period).first} – {cycleDates(period).last})
          </p>
        )}
      </div>

      <ErrorText error={error ?? mutation.error} />

      <Button
        type="submit"
        className="h-12 text-base"
        loading={mutation.isPending}
      >
        {editing ? "Lưu thay đổi" : "Thêm thu nhập"}
      </Button>
    </form>
  );
}
