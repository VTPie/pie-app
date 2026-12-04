-- Pie chỉ dùng cho một người: database chỉ chứa tối đa một tài khoản.
-- Đây là lớp chặn cuối, kể cả khi "Allow new users to sign up" vô tình bị bật lại
-- hay có ai gọi thẳng API đăng ký. Tài khoản duy nhất được tạo trong Supabase Dashboard.
-- Muốn đổi tài khoản: sửa email/mật khẩu của user hiện có, hoặc xóa user đó rồi tạo user mới.

create or replace function public.auth_users_single_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Khóa để hai lần tạo tài khoản cùng lúc không lọt qua kiểm tra.
  perform pg_advisory_xact_lock(hashtext('pie_single_user'));
  if exists (select 1 from auth.users) then
    raise exception 'single_user_only: ứng dụng chỉ cho phép một tài khoản'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.auth_users_single_user() from public, anon, authenticated;

create trigger auth_users_single_user
  before insert on auth.users
  for each row execute function public.auth_users_single_user();
