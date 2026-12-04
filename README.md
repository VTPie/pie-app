# Pie

Ứng dụng thống kê chi tiêu cá nhân. Bản web (có PWA) làm trước; app iOS làm sau, dùng chung backend Supabase và đồng bộ realtime.

## Tính năng (theo spec)

1. **Thống kê chi tiêu theo tháng**: bảng 3 cột *Loại chi tiêu · Ngày chi · Số tiền*. Chi tiêu loại "Khác" hiển thị chi tiết chi tiêu thay cho tên.
   Một "tháng" là kỳ **từ ngày 10 đến hết ngày 09 tháng sau**, đặt tên theo tháng bắt đầu: "Tháng 12/2026" = 10/12/2026 → 09/01/2027 (đổi ngày bắt đầu ở `CYCLE_START_DAY`, `web/lib/format.ts`).
2. **Thêm chi tiêu**: chọn loại từ danh sách (Điện (nhà), Wifi (nhà), Trọ, Điện (Trọ), Nước (Trọ), Quản lý (Trọ), Gia đình, Ăn uống, Skincare, Khác) và nhập số tiền. Ngày chi là ngày hiện tại. Chọn "Khác" thì hiện thêm ô nhập chi tiết. Chi tiêu trừ vào **Ví chi tiêu**.
   Chọn được **tính vào kỳ sau** (xài thẻ tín dụng, trả sau): ngày chi vẫn là ngày thật, nhưng khoản đó nằm ở kỳ tháng sau và có nhãn "Trả sau" trong bảng.
3. **Thêm thu nhập** (Lương, Freelance, Cashback, Khác), chọn ví nhận tiền và ngày nhận (không sau hôm nay). Quy tắc ví nhận: **Lương, Cashback → chỉ Ví chi tiêu; Freelance → chỉ Ví tiết kiệm; Khác → ví nào cũng được** (form khóa ví không hợp lệ, DB cũng chặn bằng trigger `incomes_check_wallet_rule`). Ô ghi chú chỉ hiện với nguồn "Khác"; trong lịch sử hiển thị dạng "Khác (ghi chú)". Thu nhập sửa được (nút bút chì trong lịch sử). Bộ lọc tháng xem được tới kỳ tháng sau.
4. **Sửa chi tiêu** (đổi được cả ngày chi, phòng khi ghi nhầm).
5. **Xóa chi tiêu** (có hộp xác nhận).
6. **Số dư 2 ví** (Ví chi tiêu, Ví tiết kiệm), **chuyển tiền qua lại** giữa 2 ví. Số dư Ví chi tiêu hiển thị **theo kỳ đang lọc** (thu nhập + tiền chuyển đến − tiền chuyển đi − chi tiêu trong kỳ); Ví tiết kiệm hiện số dư tích lũy từ trước tới nay. Hai thẻ ví là 2 tab: Ví chi tiêu hiện bảng chi tiêu; Ví tiết kiệm hiện toàn bộ lịch sử tiền vào/ra kèm số dư sau mỗi giao dịch (chuyển ví hiển thị dạng "Từ/Sang Ví chi tiêu (ghi chú)"). Thu nhập và lần chuyển ví đều sửa, xóa được (điện thoại: nút "⋯").

Ngoài spec: danh sách "Thu nhập & chuyển ví" theo tháng, xóa được từng mục nếu ghi nhầm.

## Cấu trúc

```
pie-app/
├── supabase/
│   ├── migrations/      Schema, RLS, view số dư ví
│   ├── seed.sql         Dữ liệu mẫu local (tài khoản demo + ~3 tháng dữ liệu)
│   └── config.jsonc
└── web/                 Next.js 16 + TanStack Query + Tailwind (PWA)
    ├── app/page.tsx     Màn hình chính: ví, bảng chi tiêu, lịch sử ví
    ├── app/login/       Đăng nhập (không có đăng ký)
    ├── components/      Form chi tiêu, thu nhập, chuyển ví; UI dùng chung
    ├── lib/catalog.ts   Danh mục chi tiêu và nguồn thu (mã ↔ tên hiển thị)
    ├── lib/queries.ts   Toàn bộ truy cập dữ liệu
    └── public/sw.js     Service worker
```

### Dữ liệu

| Bảng | Nội dung |
|---|---|
| `wallets` | 2 ví mỗi người (`spending`, `saving`), tự tạo khi tạo tài khoản |
| `expenses` | Chi tiêu: `category` (mã), `detail` (bắt buộc khi `khac`), `amount`, `spent_at` (ngày chi thật), `period_month` (kỳ tính, ví dụ `2026-12-01` = Tháng 12/2026; thiếu thì DB tự suy từ `spent_at` theo giờ Việt Nam) |
| `incomes` | Thu nhập: `wallet_id`, `source`, `note`, `amount` |
| `transfers` | Chuyển ví: `from_wallet_id`, `to_wallet_id`, `amount` |
| `wallet_balances` (view) | Số dư = thu nhập + tiền chuyển đến − tiền chuyển đi − chi tiêu |

Số dư không lưu cứng mà tính từ lịch sử, nên sửa hay xóa một mục thì số dư tự đúng lại.
Mọi bảng có `updated_at` và `deleted_at` (xóa mềm) để app iOS sau này đồng bộ được.

Deploy lên Vercel + Supabase cloud: xem [DEPLOY.md](DEPLOY.md).

## Chạy local

Cần: Node.js 20.9+ (nên dùng 22/24), pnpm, Docker Desktop đang chạy.

```bash
pnpm install                 # thư mục gốc: cài Supabase CLI
pnpm --dir web install
pnpm db:start                # Supabase trong Docker
pnpm web:dev                 # http://localhost:3000
```

Tài khoản demo có sẵn dữ liệu mẫu: xem đầu file `supabase/seed.sql`. App chỉ cho **một tài khoản**: không có đăng ký (`enable_signup: false` trong `supabase/config.jsonc`), và database từ chối tạo user thứ hai (migration `single_user`). Muốn dùng tài khoản khác ở local thì sửa user demo trong Studio, hoặc xóa nó trước khi tạo user mới.

| Địa chỉ | Dùng để |
|---|---|
| http://localhost:3000 | Web app |
| http://127.0.0.1:54323 | Supabase Studio: xem, sửa dữ liệu |
| http://127.0.0.1:54324 | Hộp thư test |

| Lệnh | Tác dụng |
|---|---|
| `pnpm db:start` / `pnpm db:stop` | Bật / tắt Supabase local |
| `pnpm db:reset` | Xóa sạch DB, chạy lại migration + seed |
| `pnpm db:types` | Sinh lại type TypeScript sau khi đổi schema |
| `pnpm web:build && pnpm web:start` | Chạy bản production (service worker chỉ bật ở bản này) |

### Đổi schema

1. `pnpm exec supabase migration new <ten>` rồi viết SQL
2. `pnpm db:reset`
3. `pnpm db:types`

## Test trên iPhone (cùng Wi-Fi)

1. `pnpm --dir web dev -H 0.0.0.0`
2. Trên iPhone mở `http://<IP-LAN-của-Mac>:3000` (web tự gọi Supabase ở cùng IP, cổng 54321). Việc tự đổi host này chỉ có ở `pnpm dev`. Bản build (`pnpm build && pnpm start`) gọi đúng `NEXT_PUBLIC_SUPABASE_URL`, nên muốn test bản build qua LAN thì đặt biến đó thành `http://<IP-LAN-của-Mac>:54321` rồi build lại.
3. Safari → Chia sẻ → Thêm vào Màn hình chính

Qua `http://` + IP LAN, iOS không bật service worker (cần HTTPS), nên app mở được nhưng không chạy offline.

## Logo

Ảnh gốc: `design/logo/pie-logo-source.jpg` (1024 × 1024, nét đen trên nền trắng). Các file app dùng được cắt từ ảnh này:

| File | Dùng cho |
|---|---|
| `web/public/icons/icon-192.png`, `icon-512.png` | Icon PWA |
| `web/public/icons/maskable-512.png` | Icon PWA trên Android (logo thu nhỏ vào vùng an toàn 80%) |
| `web/app/apple-icon.png` (180) | Icon màn hình chính iPhone |
| `web/app/icon.png` (64) | Favicon |
| `web/public/logo.png` (256) | Header và trang đăng nhập (chế độ tối tự đảo màu) |

Đổi logo: thay ảnh gốc rồi tạo lại các file trên (ví dụ bằng `sips -Z <cỡ>` + `--padToHeightWidth`), và tăng `VERSION` trong `web/public/sw.js` để máy đã cài PWA tải icon mới.
