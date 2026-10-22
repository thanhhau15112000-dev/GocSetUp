# Kế hoạch phase tiếp theo: Bộ lọc và khuyến mãi

- **Trạng thái:** PLAN ONLY — chưa sửa chức năng.
- **Ngày lập:** 2026-10-13.
- **Phạm vi:** lọc sản phẩm, sale được cấu hình từ trang admin, phiếu/mã sale.

## Mục tiêu

1. Giúp khách tìm sản phẩm theo từ khóa, danh mục và tình trạng còn hàng.
2. Để admin cấu hình chương trình sale và điều kiện kích hoạt.
3. Cho khách nhập mã sale và nhận phản hồi rõ ràng khi mã hợp lệ hoặc không hợp lệ.
4. Giữ giá tiền chỉ hiển thị ở trang chi tiết sản phẩm theo yêu cầu hiện tại.

## Hiện trạng đã xác minh

- Dự án dùng JavaScript thuần, Node.js, Tailwind và JSON Server. `README.md:14-24` mô tả cấu trúc `pages`, `components`, `features`, `data`.
- Trang chủ truyền toàn bộ sản phẩm vào `renderProducts`; `products.js:34-49` dựng thẻ cho từng sản phẩm, chưa có state hay điều khiển lọc. Hiện có 8 sản phẩm và 20 danh mục (`README.md:25`), nên lọc phía trình duyệt là đủ cho dữ liệu mẫu.
- Dữ liệu sản phẩm đã có `categoryID`, `name`, `description`, `price`, `stockQuantity`; chưa có schema campaign, trigger hay coupon (`src/server/data/db.json`). Giá tham khảo có thể thuộc nhiều tiền tệ và chưa gồm thuế/phí (`README.md:25`).
- Giá chỉ được render ở chi tiết sản phẩm sau thay đổi gần đây; thẻ sản phẩm và giỏ không render giá (`src/client/components/product-detail.js`, `src/client/components/products.js`, `src/client/features/cart.js`).
- Router hiện nằm trong `src/client/pages/home.js:34-112`; chưa có route/trang admin. Các feature hiện khởi tạo qua hàm như `initializeCart()` và trả hàm cleanup khi rời trang.
- Node server hiện chỉ chấp nhận `GET`/`HEAD` và cung cấp `GET /api/catalog` (`src/server/server.js:63-130`). Nó ghép `/categories` và `/products` từ JSON Server; chưa có API quản lý sale.
- Tài khoản hiện lưu trong `localStorage`, không có role admin phía server (`README.md:34-35`). Giỏ cũng là dữ liệu trình duyệt; chưa có API đơn hàng/thanh toán hay trừ tồn (`README.md:32-33`).
- JSON Server mặc định hỗ trợ endpoint CRUD cho collection và lọc query; tài liệu đúng phiên bản cài trong repo là `node_modules/json-server/README.md:138-177`. Đây là API demo local, không tự cung cấp xác thực/kiểm tra quyền.

## Quyết định và giả định hiện có

- **Đã chốt:** lượt này chỉ tạo plan, không implement.
- **Đã chốt:** sale trigger được cấu hình từ phía admin/site setup. Plan không giả định trigger phát sinh tự động từ số lượng tồn hay hành vi giỏ của khách.
- **Giả định để lập plan:** repo chưa có trang admin, nên cần một trang setup admin demo trong ứng dụng; route, quyền truy cập và dữ liệu lưu phải được chốt trước khi code.
- **Đang giữ:** giá tiền chỉ hiển thị ở chi tiết sản phẩm. Nếu nhập mã ở giỏ, mặc định chỉ hiển thị trạng thái áp dụng/thất bại, không hiển thị giá, tổng tiền hoặc số tiền giảm.
- **Đề xuất cho MVP:** lọc theo từ khóa, danh mục và còn hàng; chưa lọc theo khoảng giá vì catalog có nhiều tiền tệ.
- **Đề xuất cho MVP:** dùng ưu đãi phần trăm trước. Mã giảm số tiền cố định cần chốt tiền tệ và cách xử lý giỏ có nhiều tiền tệ.
- **Giới hạn:** với API và tài khoản hiện tại, sale/mã chỉ có thể là demo. Không thể bảo đảm mã dùng một lần, giới hạn lượt dùng, chống sửa dữ liệu hoặc trừ ưu đãi thật nếu chưa có xác thực server và luồng đơn hàng.

## Phase 0 — Chốt contract sale/admin trước khi code

### Việc cần chốt

1. Dùng trang cấu hình mới trong website hay nguồn admin bên ngoài? **Đề xuất:** tạo trang cấu hình demo riêng vì repo chưa có trang admin; ghi rõ chỉ dùng local/demo.
2. Admin được cấu hình loại trigger nào? Ví dụ: admin bật/tắt thủ công, hoặc đặt thời gian bắt đầu/kết thúc để hệ thống tự kích hoạt. Cần xác định múi giờ và biên thời gian trước khi code.
3. Trigger áp dụng cho sản phẩm cụ thể, danh mục hay toàn bộ catalog? Nếu hai campaign cùng áp dụng thì ưu tiên campaign nào và có cộng dồn không?
4. Sale code là mã phần trăm hay mã số tiền cố định? Mã áp dụng lên tất cả sản phẩm hay tập sản phẩm được chọn? Có hạn dùng hay giới hạn lượt không?
5. Khi mã được nhập trong giỏ, có giữ yêu cầu ẩn giá hoàn toàn trong giỏ không? Nếu có, giao diện chỉ có thể báo trạng thái mã; không thể cho khách xem số tiền giảm.
6. Nếu cần admin thực sự có quyền riêng, cần quyết định cơ chế đăng nhập/role phía server. `localStorage` hiện tại không chứng minh người dùng là admin.

### Tài liệu/pattern đã khám phá

- Catalog hiện tại: `README.md:16-25`, `src/client/data/catalog.js:3-40`, `src/server/server.js:63-105`.
- Pattern ghép trang và route: `src/client/pages/home.js:34-112`; pattern khởi tạo/cleanup feature: `src/client/features/cart.js:68-100`.
- Pattern hiển thị danh sách: `src/client/components/storefront-page.js:9-26`, `src/client/components/products.js:34-49`.
- Data/API demo: `src/server/data/db.json`; JSON Server 0.17.4 docs tại `node_modules/json-server/README.md:138-177`, `349-418`, `438-531`.

### API hiện có được phép dựa vào

- Trình duyệt gọi `GET /api/catalog` ở Node server.
- Node server gọi `GET /categories` và `GET /products` ở JSON Server.
- JSON Server có collection route mặc định; `PATCH /products/:id` được README ghi nhận để sửa tồn kho mẫu.
- **Chưa tồn tại:** API admin, API sale/coupon, API checkout hoặc API redeem. Không coi các route đề xuất trong phase sau là đã có.

### Kết quả phase 0

Ghi rõ trigger, đối tượng áp dụng, code rules, cách hiển thị và giới hạn admin demo trong acceptance contract trước khi tạo schema hoặc UI. Nếu chưa có quyết định về tiền tệ/giảm giá, không tạo giá sale có thể bị hiểu là giá bán thực.

## Phase 1 — Bộ lọc sản phẩm

### Làm gì

- Thêm bộ điều khiển lọc trên khu vực danh sách sản phẩm: từ khóa, danh mục, còn hàng và nút xóa bộ lọc.
- Sinh lựa chọn danh mục từ các danh mục thực sự có sản phẩm, tránh hiển thị danh mục rỗng trong khi catalog có 20 danh mục nhưng chỉ 8 sản phẩm.
- Lọc trên danh sách đã tải bằng `Array.filter`; không sửa/mutate catalog gốc và không cần API mới cho quy mô hiện tại.
- Cập nhật số kết quả, trạng thái không có kết quả và trạng thái bộ lọc đã chọn. Giữ liên kết từ thẻ tới `#/product/:slug`.
- Giữ giá ẩn trên danh sách; bộ lọc giá chưa nằm trong MVP.

### File dự kiến

- Tạo `src/client/components/product-filters.js` cho HTML bộ lọc.
- Tạo `src/client/features/product-filters.js` cho state, lọc và cleanup event listeners.
- Nối từ `src/client/components/storefront-page.js` và khởi tạo/cleanup tại `src/client/pages/home.js` theo pattern hiện có.
- Chỉnh `src/client/components/products.js` nếu cần để render danh sách kết quả và trạng thái rỗng.

### Kiểm tra chấp nhận

- Từ khóa không phân biệt hoa/thường; tìm kiếm khớp tên và mô tả.
- Chọn danh mục + còn hàng cùng lúc cho kết quả giao nhau; đổi bộ lọc không nhân đôi card.
- Xóa bộ lọc trả lại đủ sản phẩm; không có kết quả hiển thị hướng dẫn reset.
- Sản phẩm hết hàng không lọt vào bộ lọc “còn hàng”; card và detail link vẫn hoạt động.
- Mọi kích thước màn hình vẫn dùng được, không có giá xuất hiện trên danh sách.

### Guardrails

- Không thêm thư viện lọc/search; không gọi JSON Server trực tiếp từ component.
- Không thêm lọc giá cho catalog đa tiền tệ nếu chưa có contract tiền tệ chuẩn.
- Không thay đổi model tồn kho hoặc ý nghĩa dữ liệu sản phẩm.

## Phase 2 — Admin cấu hình sale và trigger

### Làm gì

- Sau khi Phase 0 chốt quyền và kiểu trigger, thiết kế schema campaign rõ ràng: id, tên, trạng thái admin, phạm vi áp dụng, loại/giá trị ưu đãi và cấu hình trigger đã chốt.
- Nếu chọn schedule, định nghĩa timestamp ISO, múi giờ thống nhất và khoảng hiệu lực `[startsAt, endsAt)`; cập nhật UI khi campaign bắt đầu/kết thúc dù trang vẫn mở.
- Tạo trang cấu hình admin theo route do Phase 0 chốt; cho admin tạo/sửa/tắt campaign và xem lỗi validation.
- Nối campaign vào catalog/client validator hoặc API cùng-origin mới. Cập nhật server và client contract đồng bộ; nếu đổi shape catalog thì bump `schemaVersion` đồng thời.
- Cho phép hiển thị nhãn sale và giá sale chỉ ở chi tiết sản phẩm theo yêu cầu hiện tại; giữ giá gốc/source metadata để không nhầm giá tham khảo bên ngoài với giá bán của shop.

### File dự kiến

- Tạo component/feature admin tương ứng dưới `src/client/components/` và `src/client/features/`.
- Mở rộng `src/server/data/db.json`, `src/server/server.js` và `src/client/data/catalog.js` nếu contract cần API/schema mới.
- Hiển thị chiến dịch ở `src/client/components/product-detail.js`; card chỉ có nhãn sale nếu được chốt, không render số tiền.

### Kiểm tra chấp nhận

- Campaign tắt, chưa tới hạn, đang chạy và hết hạn có trạng thái phân biệt đúng.
- Trigger chỉ áp dụng cho scope đã cấu hình; sản phẩm ngoài scope không bị đổi.
- Ngày biên bắt đầu/kết thúc, timezone không hợp lệ, giá trị ưu đãi âm/vượt giới hạn và id sản phẩm/danh mục không tồn tại đều bị từ chối.
- Reload trang giữ cấu hình đã lưu; lỗi API không làm hỏng trang storefront.
- Chỉ chi tiết sản phẩm hiển thị số giá; không có số giá trong card hoặc giỏ.

### Guardrails

- Không coi localStorage hoặc route ẩn là phân quyền admin.
- Không mở API ghi công khai như tính năng production. JSON Server CRUD mặc định không có auth/validation.
- Không ghi đè giá tham khảo gốc; không tuyên bố tồn kho được giữ/trừ hay sale đã được thanh toán.
- Nếu admin page chỉ là demo local thì ghi rõ giới hạn; production cần role/auth, kiểm tra server và persistence phù hợp.

## Phase 3 — Phiếu/mã sale

### Làm gì

- Chốt schema code: chuẩn hóa (trim/uppercase), bật/tắt, hạn dùng, campaign/scope liên kết và kiểu giảm giá.
- Thêm ô nhập mã trong giỏ và trạng thái “đã áp dụng”, “không tìm thấy”, “chưa có hiệu lực”, “hết hạn”, “không áp dụng cho sản phẩm này”.
- Tính hợp lệ từ nguồn campaign/code do API cung cấp; không nhận discount value do client gửi lên làm dữ liệu đáng tin.
- Theo đề xuất MVP, chỉ hỗ trợ percentage code cho demo. Nếu chọn fixed amount, bắt buộc chốt currency và cách áp dụng với sản phẩm khác tiền tệ.
- Chốt stacking trước khi code; đề xuất không cộng dồn nhiều campaign/mã trên cùng sản phẩm.
- Giữ trạng thái mã theo hợp đồng cart được chốt; nếu lưu thêm vào localStorage phải đọc dữ liệu cũ an toàn và xóa mã khi mã hết hạn/không còn tồn tại.

### File dự kiến

- `src/client/components/cart.js`, `src/client/features/cart.js` cho form, trạng thái và tương tác mã.
- `src/client/data/catalog.js`, `src/server/server.js`, `src/server/data/db.json` nếu promo/code nằm trong data API.
- Nếu yêu cầu dùng một lần, giới hạn theo tài khoản hoặc ghi nhận redeem thật: cần thêm xác thực server và API order/redemption; đó là mở rộng scope riêng, không giả lập bằng localStorage.

### Kiểm tra chấp nhận

- Mã có/không có, khoảng trắng, chữ hoa/thường, mã tắt, chưa tới hạn, vừa hết hạn và code thuộc scope khác.
- Nhập mã sai không làm thay đổi cart; bỏ mã/đổi mã cập nhật trạng thái chính xác.
- Cart cũ không có trường code vẫn tải được; dữ liệu lưu hỏng không làm mất khả năng thao tác giỏ.
- Theo quyết định hiện tại, giỏ không hiển thị giá/tổng tiền/số tiền giảm. Nếu cần số tiền giảm thì phải xin đổi contract hiển thị giá trước khi implement.

### Guardrails

- Không hứa giới hạn lượt dùng, mỗi người một mã, chống gian lận hoặc redeem thành công khi chưa có server-side order/auth.
- Không để code riêng tư trong catalog client nếu việc lộ code gây thiệt hại; mọi dữ liệu client tải xuống đều có thể xem.
- Không chuyển đổi tiền tệ ngầm; không trừ một số tiền VND khỏi giá SGD/USD.

## Phase 4 — Kiểm chứng tích hợp

- Chạy build hiện có `npm run build` và kiểm tra cú pháp JavaScript bằng `node --check` trên file đã đổi.
- Chạy app theo README: `npm run db`, `npm run dev`; xác nhận `GET /api/catalog` còn tải được schema mới.
- Kiểm tra thủ công filter, reset/empty state, chi tiết sản phẩm, campaign trigger, code hợp lệ/sai/hết hạn/tắt, cart cũ, tồn kho 0 và vượt tồn.
- Kiểm tra lỗi db/API, lưu localStorage thất bại và chuyển route để bảo đảm listener/timer được cleanup.
- Rà soát tất cả nơi render giá: chỉ trang chi tiết sản phẩm được hiện giá theo contract hiện tại.
- Không tuyên bố admin security, redeem thật, checkout hay giảm tồn nếu chưa có các API đó và bằng chứng runtime tương ứng.

## Điều kiện bắt đầu implement

Chỉ chuyển plan này thành code sau khi chốt các mục ở Phase 0, đặc biệt:

1. Trang admin mới hay cấu hình trực tiếp; nếu có trang mới thì quyền admin được đảm bảo ở mức demo nào?
2. Trigger do admin cấu hình cụ thể là bật/tắt thủ công hay lịch thời gian/điều kiện khác?
3. Mã giảm theo phần trăm hay số tiền; campaign và code có cộng dồn không?
4. Mã trong giỏ chỉ báo trạng thái hay m muốn thấy cả số tiền giảm (điều này sẽ đổi quy tắc “giá chỉ ở chi tiết”)?

