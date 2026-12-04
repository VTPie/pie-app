-- Kỳ tính của chi tiêu, tách khỏi ngày chi thật.
-- Một kỳ chạy từ ngày 10 tháng này đến hết ngày 09 tháng sau và được đặt tên theo tháng bắt đầu.
-- period_month lưu ngày đầu tháng của tháng bắt đầu kỳ: "Tháng 12/2026" = 2026-12-01.
-- Mặc định kỳ suy ra từ spent_at; người dùng có thể chọn kỳ sau (xài thẻ tín dụng, trả sau).

alter table public.expenses add column period_month date;

-- Kỳ chứa một thời điểm, theo giờ Việt Nam (ứng dụng chỉ dùng ở VN).
create or replace function public.period_of(p_at timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select (date_trunc('month', (p_at at time zone 'Asia/Ho_Chi_Minh') - interval '9 days'))::date;
$$;

update public.expenses set period_month = public.period_of(spent_at) where period_month is null;

alter table public.expenses
  alter column period_month set not null,
  add constraint expenses_period_first_day check (extract(day from period_month) = 1);

-- Client luôn gửi period_month; trigger chỉ điền khi thiếu (dữ liệu seed, client cũ).
create or replace function public.expenses_fill_period()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.period_month is null then
    new.period_month := public.period_of(new.spent_at);
  end if;
  return new;
end;
$$;

create trigger expenses_fill_period
  before insert or update on public.expenses
  for each row execute function public.expenses_fill_period();

create index expenses_user_period_idx on public.expenses (user_id, period_month) where deleted_at is null;
