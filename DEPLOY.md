# Deploy Pie lên Vercel + Supabase cloud

Thứ tự: **Supabase trước**, vì Vercel cần URL và key của Supabase.

Web nằm trong `web/`, chỉ cần 2 biến môi trường:

| Biến | Giá trị |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL, dạng `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key, dạng `sb_publishable_…` |

## 1. Supabase cloud

### 1.1 Tạo project

supabase.com → **New project**:

- Region: **Southeast Asia (Singapore)**, gần Việt Nam nhất.
- Mật khẩu database: lưu vào trình quản lý mật khẩu, không ghi vào code.
- **Data access**:

  | Option | Chọn | Lý do |
  |---|---|---|
  | Enable Data API | **Bật** | Web gọi Supabase qua REST API (supabase-js). Tắt là app không đọc/ghi được. |
  | Grant API access to new tables automatically | **Tắt** | Migration đã tự `GRANT` đúng quyền cần dùng. Tắt thì bảng tạo sau này không tự lộ ra API. |
  | Enable RLS on new tables automatically | **Bật** | Lưới an toàn: bảng nào quên bật RLS cũng được bật. Migration đã bật RLS cho mọi bảng. |

  Vì đã tắt auto-grant, sau này **thêm bảng mới** thì phải viết `GRANT` cho `authenticated` ngay trong migration đó (xem cuối `20261204120000_init.sql`), nếu không app sẽ gặp lỗi `permission denied`.

### 1.2 Đẩy schema lên

Chạy ở thư mục gốc `pie-app`. `<project-ref>` là đoạn mã trong URL dashboard.

```bash
pnpm exec supabase login
```

```bash
pnpm exec supabase link --project-ref <project-ref>
```

```bash
pnpm exec supabase db push
```

`db push` chạy các file trong `supabase/migrations/`:

- bảng
- RLS
- trigger tạo 2 ví khi tạo tài khoản
- chặn tài khoản thứ hai (database chỉ chứa tối đa 1 user)
- kỳ chi tiêu 10 → 09
- rule nguồn tiền ↔ ví
- realtime

`supabase/seed.sql` **không** được chạy, nên trên cloud không có tài khoản demo hay dữ liệu mẫu.

> ⚠️ **Không chạy `supabase config push`.** `supabase/config.jsonc` là cấu hình cho Supabase **local**: `site_url` và Redirect URLs trỏ về `localhost`. Lệnh này ghi đè cấu hình Auth của production bằng các giá trị đó. Cấu hình production (mục 1.3) chỉ sửa trong Dashboard. `db push` thì an toàn: lệnh này chỉ chạy migration, không đụng tới cấu hình Auth.

### 1.3 Tắt đăng ký và tạo tài khoản duy nhất

App không có trang đăng ký. Chỉ một tài khoản, do bạn tạo trong dashboard.

1. Authentication → **Sign In / Providers** → tắt **Allow new users to sign up**.
2. Authentication → **Users** → **Add user** → **Create new user**:
   - Email và mật khẩu của bạn (mật khẩu ít nhất 6 ký tự, lưu vào trình quản lý mật khẩu).
   - Tick **Auto Confirm User**, khỏi cần email xác nhận.
3. Authentication → **URL Configuration**:
   - **Site URL**: `https://<tên-app>.vercel.app`. Nếu chưa có thì điền sau bước 2.
   - **Redirect URLs**: `https://<tên-app>.vercel.app/**`

Hai lớp chặn:

- Supabase Auth từ chối mọi yêu cầu đăng ký (`signup_disabled`).
- Kể cả khi lỡ bật lại đăng ký, database vẫn từ chối tạo user thứ hai (`single_user_only`), kể cả từ dashboard.

Muốn đổi tài khoản: sửa email/mật khẩu của user hiện có trong Authentication → Users. Nếu **xóa** user thì toàn bộ dữ liệu của user đó bị xóa theo.

### 1.4 Lấy key

Project Settings → **API Keys**:

- Lấy **Project URL** và **Publishable key**.
- **Không bao giờ** đưa *secret key* vào web.

## 2. Vercel

### Cách A: qua GitHub (khuyên dùng, push là tự deploy)

1. Tạo git cho thư mục `pie-app`, đẩy lên một repo GitHub **private**. `web/.env.local` đã bị `.gitignore` loại ra.
2. vercel.com → **Add New → Project** → chọn repo.
3. **Root Directory**: `web`. Vercel tự nhận Next.js và pnpm.
4. **Environment Variables**: thêm 2 biến ở bảng trên cho Production và Preview.
5. **Deploy**.

### Cách B: deploy từ máy, không cần git

Chạy trong thư mục `web`. Khi CLI hỏi: đăng nhập, tạo project mới, thêm 2 biến môi trường.

```bash
pnpm dlx vercel
```

```bash
pnpm dlx vercel --prod
```

> Biến `NEXT_PUBLIC_…` được gắn vào code lúc build. Đổi giá trị thì phải deploy lại.
> Thiếu một trong 2 biến thì `next build` dừng với lỗi "Thiếu biến môi trường: …", nên Vercel không deploy ra bản hỏng.
> CSP trong `web/next.config.ts` cũng lấy domain Supabase từ `NEXT_PUBLIC_SUPABASE_URL` lúc build: chỉ domain đó (và chính app) được gọi tới. Đổi project Supabase mà quên deploy lại thì app không kết nối được.

## 3. Kiểm tra sau khi deploy

1. Mở `https://<tên-app>.vercel.app` → đăng nhập bằng tài khoản đã tạo ở bước 1.3. Trang đăng nhập không có link đăng ký. App đã tạo sẵn 2 ví.
2. Mở trên 2 thiết bị, thêm một khoản chi ở một bên. Bên kia phải cập nhật ngay, không cần tải lại.
3. iPhone: Safari → Chia sẻ → **Thêm vào Màn hình chính**. Có HTTPS nên service worker chạy đầy đủ.
4. Security header: chạy lệnh dưới, phải thấy `Content-Security-Policy` có `connect-src 'self' https://<project-ref>.supabase.co wss://…`, cùng `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, và **không** có `X-Powered-By`.

```bash
curl -sI https://<tên-app>.vercel.app
```

   Mở DevTools → Console: không được có lỗi "violates the following Content Security Policy".

## 4. Cập nhật về sau

- **Chỉ đổi code**: push lên GitHub (cách A) hoặc chạy lại `pnpm dlx vercel --prod` (cách B).
- **Đổi database**:
  1. `pnpm exec supabase migration new <ten>` rồi viết SQL.
  2. Thử ở máy: `pnpm db:reset`.
  3. Đẩy lên cloud: `pnpm exec supabase db push` (không dùng `config push`).
  4. Deploy code dùng thay đổi đó **sau** khi đã push migration.

## 5. Chi phí và giới hạn (gói miễn phí)

- **Supabase Free**:
  - Database 500 MB.
  - Project **tự tạm dừng sau 7 ngày không dùng**. Dữ liệu vẫn còn, vào dashboard bấm khôi phục là chạy lại.
- **Vercel Hobby**: miễn phí cho mục đích cá nhân, phi thương mại. Thương mại hóa thì cần gói Pro.
- **Email**: app không gửi email nào (không đăng ký, không quên mật khẩu). Quên mật khẩu thì đặt lại trong Authentication → Users.
