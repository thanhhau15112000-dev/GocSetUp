# Góc Setup

Khung storefront đồ setup dùng JavaScript thuần, Node.js và Tailwind CSS.

## Chạy local

1. Cài dependencies bằng `npm install` (Node.js 22 trở lên).
2. Sao chép `.env.example` thành `.env`, rồi điền `SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` từ project Supabase. Điền thêm các key API cần cho email, thanh toán và chuyên gia AI nếu dùng các tính năng đó.
3. Đăng nhập Supabase CLI, link project rồi áp dụng migration: `npm exec --yes --package=supabase@3.1.0 -- supabase login`, `npm exec --yes --package=supabase@3.1.0 -- supabase link --project-ref <project-ref>`, `npm exec --yes --package=supabase@3.1.0 -- supabase db push`.
4. Chạy `npm run migrate:supabase` để chuyển danh mục, sản phẩm, khuyến mãi, tài khoản, đơn thanh toán và ảnh đang có lên Supabase.
5. Chạy `npm run build`, sau đó `npm run dev` và mở http://127.0.0.1:3000.

`npm run dev`, `npm start` và `npm run migrate:supabase` tự nạp `.env` vào môi trường Node.js. `SUPABASE_SERVICE_ROLE_KEY` chỉ được dùng phía server; không đưa key này vào mã trình duyệt hoặc commit file `.env`.

Trang `/#/setup-ai` là cuộc trò chuyện với chuyên gia setup. AI có thể nhận ảnh JPG, PNG hoặc WebP tối đa 5 MB và dùng dữ liệu sản phẩm đang có để đưa gợi ý. Ảnh được gửi tới Groq khi người dùng gửi tin nhắn; máy chủ ứng dụng không lưu ảnh. Tính năng cần kết nối mạng, Groq API key hợp lệ và hạn mức API khả dụng. Model mặc định là `qwen/qwen3.8-27b`; đặt `GROQ_MODEL` để chọn model khác tương thích với API.

Khi sửa giao diện, chạy npm run css:watch ở một terminal riêng để Tailwind cập nhật CSS.

## Cấu trúc

- src/server: Node server và API dùng Supabase Database/Storage.
- src/server/data/db.json: dữ liệu seed local để khởi tạo hoặc nhập catalog; ứng dụng không dùng file này làm database runtime.
- supabase/migrations: schema bảng, quyền truy cập và RPC thanh toán atomic.
- scripts/migrate-to-supabase.js: nhập dữ liệu local và tải ảnh sản phẩm/avatar lên Storage.
- src/client/pages: ghép trang.
- src/client/components: các phần giao diện tái sử dụng.
- src/client/features: hành vi giao diện.
- src/client/data: tải và kiểm tra dữ liệu từ API.
- src/client/styles: Tailwind input và design tokens.
- public/assets: CSS đã build, font Manrope (Latin và tiếng Việt) cùng Rethink Sans dự phòng, ảnh lifestyle cho hero/tư vấn và ảnh minh họa danh mục.

Ảnh hero và tư vấn là ảnh lifestyle tạo cho bản khung. Ảnh trong `public/assets/images/products` là ảnh đơn sản phẩm tham khảo; tên sản phẩm và nguồn được ghi trong README cùng thư mục. `db.json` chứa 20 danh mục và 20 sản phẩm; mỗi sản phẩm có mô tả chi tiết, điểm nổi bật, `categoryID`, `stockQuantity` và giá tham khảo kèm nguồn, người bán, ngày tra cứu. Các số tồn hiện tại là dữ liệu mẫu để trình diễn, cần thay bằng số kiểm kê thật. Toàn bộ giá lưu và hiển thị bằng VND.

Font Manrope được dùng cho toàn bộ giao diện; font được nhúng cục bộ với subset Latin và tiếng Việt. Tệp font đi kèm giấy phép OFL trong `public/assets/fonts`; Rethink Sans là font dự phòng.

## Sản phẩm và tài khoản demo

- Trình duyệt lấy dữ liệu qua `GET /api/catalog`; Node server đọc catalog từ Supabase. Chỉnh sửa sản phẩm/danh mục/khuyến mãi trong trang quản trị được ghi thẳng vào Supabase Database.
- Mô tả chi tiết và danh sách điểm nổi bật của sản phẩm được lưu cùng record sản phẩm. Trang quản trị cho phép tải ảnh sản phẩm lên bucket public `product-images`; ảnh đại diện nằm trong bucket private `avatars` và chỉ tài khoản đang đăng nhập tải được qua API server.
- Giỏ hàng vẫn lưu trên trình duyệt. Đơn và lịch sử thanh toán mới được gắn với tài khoản trong Supabase. Lịch sử cũ trong localStorage được nhập một lần và hiển thị là chưa xác minh; dữ liệu này không được tính vào báo cáo doanh thu.
- Khi IPN SePay hợp lệ, RPC trong PostgreSQL khóa các sản phẩm, kiểm tra toàn bộ tồn kho, ghi giao dịch và trừ kho cùng một transaction. Callback lặp giữ nguyên kết quả; thiếu hàng chuyển đơn sang `paid_stock_issue` mà không trừ một phần tồn kho.
- Tài khoản và mật khẩu băm scrypt được lưu trong Supabase Database. Cấu hình `RESEND_API_KEY` và `RESEND_DEMO_EMAIL` trong `.env`; khi dùng `onboarding@resend.dev`, email demo phải là email của tài khoản Resend. Mã đăng ký/đặt lại mật khẩu hết hạn sau 1 phút. Session và mã xác nhận ở bộ nhớ Node server, nên cần đăng nhập/gửi lại mã sau khi server khởi động lại.
- Đăng nhập quản trị bằng `ADMIN_USERNAME` hoặc `ADMIN_EMAIL` cùng `ADMIN_PASSWORD` trong `.env`; trang đăng nhập chấp nhận tên đăng nhập hoặc email. Server kiểm tra thông tin này cho mỗi API quản trị.

## SePay Sandbox

1. Trong `.env`, đặt `SEPAY_MERCHANT_ID`, `SEPAY_SECRET_KEY` của Cổng thanh toán Sandbox và `SEPAY_PUBLIC_BASE_URL` là domain HTTPS công khai của tunnel hoặc website.
2. Chạy `npm run dev`. Khi thử local, expose cổng 3000 bằng tunnel HTTPS; mở cửa hàng bằng chính URL tunnel đã đặt trong `SEPAY_PUBLIC_BASE_URL`.
3. Trong SePay, cấu hình IPN là `<SEPAY_PUBLIC_BASE_URL>/api/sepay/ipn`, chọn xác thực `SECRET_KEY` và nhập cùng Secret Key đã đặt trong `.env`.
4. Từ giỏ hàng, chỉ sản phẩm có giá VND nguyên mới được checkout. Server tự tính giá theo danh mục hiện tại và ký form HMAC trước khi chuyển tới trang SePay Sandbox.

Đơn thanh toán Sandbox được lưu trong Supabase. Server chỉ chuyển đơn sang `paid` và trừ kho sau IPN hợp lệ khớp mã đơn, trạng thái giao dịch, tiền tệ và số tiền; callback lặp không trừ kho lần nữa. Nếu tiền đã được xác nhận nhưng tồn kho không đủ, đơn mang trạng thái `paid_stock_issue` để xử lý thủ công. Giao dịch Sandbox là giả lập, không chuyển tiền thật.

# GocSetUp
