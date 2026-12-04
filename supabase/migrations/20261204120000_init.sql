-- =============================================================
-- Pie: schema khởi tạo
--
-- Quy ước cho mọi bảng (để sau này app iOS đồng bộ được):
--   id          uuid, client tự tạo được (dùng khi offline)
--   user_id     chủ sở hữu, RLS theo auth.uid()
--   updated_at  do server đặt (trigger), dùng để đồng bộ phần thay đổi
--   deleted_at  xóa mềm, để thiết bị khác nhận được sự kiện xóa
--
-- Số dư ví KHÔNG lưu trực tiếp mà tính từ lịch sử:
--   số dư = thu nhập vào ví + tiền chuyển đến − tiền chuyển đi − chi tiêu từ ví
-- =============================================================

-- ---------- Hàm dùng chung ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    -- Không cho đổi chủ sở hữu hay thời điểm tạo
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  else
    new.created_at := now();
  end if;
  return new;
end;
$$;

-- ---------- Ví ----------
create table public.wallets (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('spending', 'saving')),
  name       text not null check (char_length(btrim(name)) between 1 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, kind)
);

create trigger wallets_set_updated_at
  before insert or update on public.wallets
  for each row execute function public.set_updated_at();

-- Ví có thuộc người đang đăng nhập không (dùng trong RLS của các bảng khác)
create or replace function public.owns_wallet(p_wallet_id uuid, p_kind text default null)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.wallets w
    where w.id = p_wallet_id
      and w.user_id = (select auth.uid())
      and w.deleted_at is null
      and (p_kind is null or w.kind = p_kind)
  );
$$;

-- ---------- Chi tiêu ----------
-- category là mã cố định; tên hiển thị nằm ở client (web/lib/catalog.ts)
create table public.expenses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  wallet_id  uuid not null references public.wallets (id),
  category   text not null check (category in (
               'dien_nha', 'wifi_nha', 'tro', 'dien_tro', 'nuoc_tro',
               'quan_ly_tro', 'gia_dinh', 'an_uong', 'skincare', 'khac')),
  detail     text not null default '' check (char_length(detail) <= 200),
  amount     bigint not null check (amount > 0),
  spent_at   timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- Chọn "Khác" thì bắt buộc có chi tiết
  constraint expenses_khac_needs_detail check (category <> 'khac' or char_length(btrim(detail)) > 0)
);

create index expenses_user_spent_idx on public.expenses (user_id, spent_at desc) where deleted_at is null;
create index expenses_wallet_idx on public.expenses (wallet_id) where deleted_at is null;
create index expenses_user_updated_idx on public.expenses (user_id, updated_at);

create trigger expenses_set_updated_at
  before insert or update on public.expenses
  for each row execute function public.set_updated_at();

-- ---------- Thu nhập ----------
create table public.incomes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  wallet_id   uuid not null references public.wallets (id),
  source      text not null check (source in ('luong', 'freelance', 'cashback', 'khac')),
  note        text not null default '' check (char_length(note) <= 200),
  amount      bigint not null check (amount > 0),
  received_at timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create index incomes_user_received_idx on public.incomes (user_id, received_at desc) where deleted_at is null;
create index incomes_wallet_idx on public.incomes (wallet_id) where deleted_at is null;
create index incomes_user_updated_idx on public.incomes (user_id, updated_at);

create trigger incomes_set_updated_at
  before insert or update on public.incomes
  for each row execute function public.set_updated_at();

-- ---------- Chuyển tiền giữa 2 ví ----------
create table public.transfers (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  from_wallet_id uuid not null references public.wallets (id),
  to_wallet_id   uuid not null references public.wallets (id),
  amount         bigint not null check (amount > 0),
  note           text not null default '' check (char_length(note) <= 200),
  transferred_at timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  constraint transfers_different_wallets check (from_wallet_id <> to_wallet_id)
);

create index transfers_user_at_idx on public.transfers (user_id, transferred_at desc) where deleted_at is null;
create index transfers_from_idx on public.transfers (from_wallet_id) where deleted_at is null;
create index transfers_to_idx on public.transfers (to_wallet_id) where deleted_at is null;
create index transfers_user_updated_idx on public.transfers (user_id, updated_at);

create trigger transfers_set_updated_at
  before insert or update on public.transfers
  for each row execute function public.set_updated_at();

-- ---------- Số dư ví (view, chạy với quyền người gọi nên RLS vẫn áp dụng) ----------
create view public.wallet_balances
with (security_invoker = true)
as
select
  w.id,
  w.kind,
  w.name,
  (
      coalesce((select sum(i.amount) from public.incomes i
                where i.wallet_id = w.id and i.deleted_at is null), 0)
    + coalesce((select sum(t.amount) from public.transfers t
                where t.to_wallet_id = w.id and t.deleted_at is null), 0)
    - coalesce((select sum(t.amount) from public.transfers t
                where t.from_wallet_id = w.id and t.deleted_at is null), 0)
    - coalesce((select sum(e.amount) from public.expenses e
                where e.wallet_id = w.id and e.deleted_at is null), 0)
  )::bigint as balance
from public.wallets w
where w.deleted_at is null;

-- ---------- Row Level Security ----------
alter table public.wallets enable row level security;
alter table public.expenses enable row level security;
alter table public.incomes enable row level security;
alter table public.transfers enable row level security;

create policy "wallets: đọc của mình" on public.wallets
  for select to authenticated using (user_id = (select auth.uid()));
create policy "wallets: đổi tên ví của mình" on public.wallets
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "expenses: đọc của mình" on public.expenses
  for select to authenticated using (user_id = (select auth.uid()));
create policy "expenses: thêm vào ví chi tiêu của mình" on public.expenses
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.owns_wallet(wallet_id, 'spending'));
create policy "expenses: sửa của mình" on public.expenses
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.owns_wallet(wallet_id, 'spending'));

create policy "incomes: đọc của mình" on public.incomes
  for select to authenticated using (user_id = (select auth.uid()));
create policy "incomes: thêm vào ví của mình" on public.incomes
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.owns_wallet(wallet_id));
create policy "incomes: sửa của mình" on public.incomes
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.owns_wallet(wallet_id));

create policy "transfers: đọc của mình" on public.transfers
  for select to authenticated using (user_id = (select auth.uid()));
create policy "transfers: thêm giữa ví của mình" on public.transfers
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.owns_wallet(from_wallet_id) and public.owns_wallet(to_wallet_id)
  );
create policy "transfers: sửa của mình" on public.transfers
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.owns_wallet(from_wallet_id) and public.owns_wallet(to_wallet_id)
  );
-- Không có policy DELETE: client chỉ xóa mềm (đặt deleted_at).

revoke all on public.wallets, public.expenses, public.incomes, public.transfers, public.wallet_balances from anon;
grant select, update on public.wallets to authenticated;
grant select, insert, update on public.expenses, public.incomes, public.transfers to authenticated;
grant select on public.wallet_balances to authenticated;
revoke execute on function public.owns_wallet(uuid, text) from anon, public;
grant execute on function public.owns_wallet(uuid, text) to authenticated;

-- ---------- Tạo 2 ví khi đăng ký ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.wallets (user_id, kind, name) values
    (new.id, 'spending', 'Ví chi tiêu'),
    (new.id, 'saving',   'Ví tiết kiệm');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Realtime ----------
alter publication supabase_realtime
  add table public.wallets, public.expenses, public.incomes, public.transfers;
