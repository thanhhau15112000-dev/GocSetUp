# Góc Setup

Khung storefront đồ setup dùng JavaScript thuần, Node.js và Tailwind CSS.

## Chạy local

1. Cài dependencies bằng npm install.
2. Sao chép `.env.example` thành `.env`, rồi điền OpenAI API key vào `API_KEY` để dùng trang chuyên gia AI. Có thể đổi model bằng `OPENAI_MODEL`.
3. Chạy npm run build để tạo CSS.
4. Mở terminal thứ nhất và chạy npm run db để khởi động JSON Server tại http://127.0.0.1:3001.
5. Mở terminal thứ hai, chạy npm run dev và mở http://127.0.0.1:3000.

`npm run dev` và `npm start` tự nạp `.env` vào môi trường Node.js. Chỉ dùng `API_KEY` ở phía server; không đưa key vào mã trình duyệt hoặc commit file `.env`.

Trang `/#/setup-ai` là cuộc trò chuyện với chuyên gia setup. AI có thể nhận ảnh JPG, PNG hoặc WebP tối đa 5 MB và dùng dữ liệu sản phẩm đang có để đưa gợi ý. Ảnh được gửi tới OpenAI khi người dùng gửi tin nhắn; máy chủ ứng dụng không lưu ảnh. Tính năng cần kết nối mạng, API key hợp lệ và hạn mức API khả dụng; OpenAI có thể tính phí theo lượng văn bản và ảnh gửi lên. Model mặc định là `gpt-5.4-mini`; đặt `OPENAI_MODEL` để chọn model khác tương thích với Responses API.

Khi sửa giao diện, chạy npm run css:watch ở một terminal riêng để Tailwind cập nhật CSS.

## Cấu trúc

- src/server: Node server và API catalog.
- src/server/data/db.json: nguồn dữ liệu duy nhất cho JSON Server, gồm danh mục, sản phẩm, giá tham khảo và tồn kho mẫu.
- src/client/pages: ghép trang.
- src/client/components: các phần giao diện tái sử dụng.
- src/client/features: hành vi giao diện.
- src/client/data: tải và kiểm tra dữ liệu từ API.
- src/client/styles: Tailwind input và design tokens.
- public/assets: CSS đã build, font Rethink Sans/Hedvig Letters Serif, ảnh lifestyle cho hero/tư vấn và ảnh minh họa danh mục.

Ảnh hero và tư vấn là ảnh lifestyle tạo cho bản khung. Ảnh trong `public/assets/images/products` là ảnh đơn sản phẩm tham khảo; tên sản phẩm và nguồn được ghi trong README cùng thư mục. `db.json` chứa 20 danh mục và 8 sản phẩm; mỗi sản phẩm có `category`, `categoryID`, `stockQuantity` và giá tham khảo kèm nguồn, người bán, ngày tra cứu. Các số tồn hiện tại là dữ liệu mẫu để trình diễn, cần thay bằng số kiểm kê thật. Giá trên sàn có thể đổi; một số listing dùng SGD hoặc USD và chưa gồm phí vận chuyển, thuế hay quy đổi.

Font Rethink Sans và Hedvig Letters Serif được dùng theo bộ font trong Figma; các tệp font đi kèm giấy phép OFL trong `public/assets/fonts`.

## Sản phẩm và tài khoản demo

- Trình duyệt lấy dữ liệu qua `GET /api/catalog`; Node server tổng hợp dữ liệu từ các endpoint `/categories` và `/products` của JSON Server. JSON Server cũng có thể được gọi trực tiếp tại `http://127.0.0.1:3001`.
- Trang sản phẩm hiển thị số tồn; giỏ không cho chọn vượt `stockQuantity` và lưu trên trình duyệt bằng `localStorage`. Khi thanh toán được xác nhận qua IPN SePay, Node server cập nhật số tồn ở JSON Server; giỏ chỉ được dọn trên trình duyệt khi trang quay về nhận trạng thái `paid` từ server.
- Cập nhật tồn mẫu bằng cách sửa `stockQuantity` trong `src/server/data/db.json` hoặc gửi `PATCH /products/:id` tới JSON Server. JSON Server ghi các thay đổi đó lại vào file; đây là API demo chạy local.
- Đăng ký và đăng nhập là luồng demo chạy trên trình duyệt. Hồ sơ, hash mật khẩu PBKDF2 có salt và phiên đăng nhập được lưu trong `localStorage`; mật khẩu thô không được lưu.
- Dữ liệu `localStorage` có thể bị người dùng sửa và không thay thế xác thực phía máy chủ. Không dùng luồng này cho tài khoản hoặc mật khẩu thật.

## SePay Sandbox

1. Trong `.env`, đặt `SEPAY_MERCHANT_ID`, `SEPAY_SECRET_KEY` của Cổng thanh toán Sandbox và `SEPAY_PUBLIC_BASE_URL` là domain HTTPS công khai của tunnel hoặc website.
2. Chạy `npm run db` và `npm run dev`. Khi thử local, expose cổng 3000 bằng tunnel HTTPS; mở cửa hàng bằng chính URL tunnel đã đặt trong `SEPAY_PUBLIC_BASE_URL`.
3. Trong SePay, cấu hình IPN là `<SEPAY_PUBLIC_BASE_URL>/api/sepay/ipn`, chọn xác thực `SECRET_KEY` và nhập cùng Secret Key đã đặt trong `.env`.
4. Từ giỏ hàng, chỉ sản phẩm có giá VND nguyên mới được checkout. Server tự tính giá theo danh mục hiện tại và ký form HMAC trước khi chuyển tới trang SePay Sandbox.

Đơn thanh toán Sandbox được lưu trong `src/server/data/payment-orders.json` (file local đã bị Git bỏ qua). Server chỉ chuyển đơn sang `paid` và trừ kho sau IPN hợp lệ khớp mã đơn, trạng thái giao dịch, tiền tệ và số tiền; callback lặp không trừ kho lần nữa. Nếu tiền đã được xác nhận nhưng tồn kho không đủ, đơn mang trạng thái `paid_stock_issue` để xử lý thủ công. Giao dịch Sandbox là giả lập, không chuyển tiền thật.

# GocSetUp
