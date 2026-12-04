-- =============================================================
-- Dữ liệu mẫu cho môi trường LOCAL (chạy lại bằng `pnpm db:reset`).
-- KHÔNG dùng cho môi trường thật.
--
-- Tài khoản demo:  demo@pie.local  /  pie-demo-123
-- Hai ví được trigger handle_new_user tạo tự động khi có user mới.
-- =============================================================

do $$
declare
  demo_id    uuid := '11111111-1111-4111-8111-111111111111';
  spending   uuid;
  saving     uuid;
  first_month timestamptz := date_trunc('month', now()) - interval '2 months';
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', demo_id, 'authenticated', 'authenticated',
    'demo@pie.local', extensions.crypt('pie-demo-123', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(),
    '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(), demo_id, demo_id::text,
    jsonb_build_object('sub', demo_id::text, 'email', 'demo@pie.local', 'email_verified', true),
    'email', now(), now(), now()
  );

  select id into spending from public.wallets where user_id = demo_id and kind = 'spending';
  select id into saving   from public.wallets where user_id = demo_id and kind = 'saving';

  -- Số dư ban đầu của ví tiết kiệm
  insert into public.incomes (user_id, wallet_id, source, note, amount, received_at)
  values (demo_id, saving, 'khac', 'Số dư ban đầu', 20000000, first_month);

  -- Mỗi tháng: lương vào ví chi tiêu, trích tiết kiệm, các khoản cố định
  insert into public.incomes (user_id, wallet_id, source, note, amount, received_at)
  select demo_id, spending, 'luong', '', 15000000, m + interval '1 day 9 hours'
  from generate_series(first_month, now(), interval '1 month') as m
  where m + interval '1 day 9 hours' <= now();

  insert into public.transfers (user_id, from_wallet_id, to_wallet_id, amount, note, transferred_at)
  select demo_id, spending, saving, 3000000, 'Trích tiết kiệm', m + interval '1 day 10 hours'
  from generate_series(first_month, now(), interval '1 month') as m
  where m + interval '1 day 10 hours' <= now();

  insert into public.expenses (user_id, wallet_id, category, detail, amount, spent_at)
  select demo_id, spending, f.category, '', f.amount, m + make_interval(days => f.day_of_month - 1, hours => 20)
  from generate_series(first_month, now(), interval '1 month') as m
  cross join (values
    ('tro',         3500000, 2),
    ('dien_tro',     420000, 5),
    ('nuoc_tro',     100000, 5),
    ('quan_ly_tro',  150000, 5),
    ('dien_nha',     600000, 8),
    ('wifi_nha',     220000, 8),
    ('gia_dinh',    2000000, 10)
  ) as f(category, amount, day_of_month)
  where m + make_interval(days => f.day_of_month - 1, hours => 20) <= now();

  -- Thu nhập thêm
  insert into public.incomes (user_id, wallet_id, source, note, amount, received_at) values
    -- Freelance chỉ vào Ví tiết kiệm; Lương và Cashback chỉ vào Ví chi tiêu. Ghi chú chỉ dùng cho nguồn Khác.
    (demo_id, saving,   'freelance', '', 4000000, first_month + interval '17 days 15 hours'),
    (demo_id, spending, 'cashback',  '', 85000,   first_month + interval '1 month 20 days 12 hours');

  -- Ăn uống, skincare và chi khác (CTE để random() tính riêng cho từng dòng)
  with candidates as (
    select
      d.day,
      p.category,
      random() as roll,
      p.chance,
      (round((p.min_amount + random() * (p.max_amount - p.min_amount)) / 1000) * 1000)::bigint as amount,
      d.day + make_interval(hours => 8 + floor(random() * 13)::int, mins => floor(random() * 60)::int) as spent_at,
      p.details[1 + floor(random() * array_length(p.details, 1))::int] as detail
    from generate_series(first_month, now(), interval '1 day') as d(day)
    cross join (values
      ('an_uong',  0.90, 30000,  150000, array['']),
      ('an_uong',  0.35, 80000,  300000, array['']),
      ('skincare', 0.04, 150000, 700000, array['']),
      ('khac',     0.10, 30000,  500000, array['Cắt tóc', 'Gửi xe tháng', 'Mua sách', 'Quà sinh nhật bạn', 'Sửa xe', 'Thuốc cảm'])
    ) as p(category, chance, min_amount, max_amount, details)
  )
  insert into public.expenses (user_id, wallet_id, category, detail, amount, spent_at)
  select demo_id, spending, category, detail, amount, spent_at
  from candidates
  where roll < chance and spent_at <= now();
end
$$;
