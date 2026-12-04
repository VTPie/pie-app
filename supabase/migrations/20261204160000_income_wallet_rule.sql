-- Quy tắc nguồn thu ↔ ví nhận:
--   Lương, Cashback  → chỉ Ví chi tiêu
--   Freelance        → chỉ Ví tiết kiệm
--   Khác             → ví nào cũng được

-- Loại ví bắt buộc của một nguồn thu (null = không ràng buộc).
create or replace function public.income_required_wallet_kind(p_source text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_source
    when 'luong' then 'spending'
    when 'cashback' then 'spending'
    when 'freelance' then 'saving'
    else null
  end;
$$;

create or replace function public.incomes_check_wallet_rule()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_required text := public.income_required_wallet_kind(new.source);
  v_kind text;
begin
  -- Không kiểm tra lại khi chỉ xóa mềm hay sửa số tiền, ghi chú, ngày.
  if tg_op = 'UPDATE' and new.wallet_id = old.wallet_id and new.source = old.source then
    return new;
  end if;
  if v_required is null then
    return new;
  end if;

  select w.kind into v_kind from public.wallets w where w.id = new.wallet_id;
  -- Ví không tồn tại / không thuộc người dùng: để RLS (owns_wallet) từ chối.
  if v_kind is not null and v_kind <> v_required then
    raise exception 'incomes_source_wallet_rule: nguồn % chỉ được vào ví %', new.source, v_required
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger incomes_check_wallet_rule
  before insert or update on public.incomes
  for each row execute function public.incomes_check_wallet_rule();
