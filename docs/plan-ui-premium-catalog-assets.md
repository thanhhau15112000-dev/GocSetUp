# Kế hoạch UI và catalog sản phẩm premium

- **Trạng thái:** UI/catalog vẫn là plan; đã gom 17 ảnh PNG thử nghiệm cho 3 sản phẩm. Gallery WALLHACK còn thiếu.
- **Ngày:** 2026-10-13.
- **Tài liệu liên quan:** `docs/phase-next-filter-sale-plan.md` là luồng riêng cho lọc và sale. Plan này không thay thế hay gộp các quyết định sale.
- **Phạm vi lượt này:** khảo sát cấu trúc, lập hướng UI và lưu asset có nguồn. Chưa sửa component, catalog, route hoặc dữ liệu sản phẩm.

## Mục tiêu

Định vị cửa hàng thành catalog tuyển chọn cho setup gaming/creator: mỗi phân khúc có ít sản phẩm đại diện, thông tin có nguồn và ảnh đủ góc để thấy hình dáng, chất liệu, chi tiết hoàn thiện. WALLHACK là tham chiếu cách kể chuyện bằng bề mặt và ánh sáng; không sao chép logo, bố cục hoặc nhận diện của hãng.

## Hiện trạng đã kiểm tra

- Dự án là JavaScript thuần, dùng Tailwind và JSON Server.
- `src/server/data/db.json` hiện có 8 sản phẩm, 20 danh mục. Mỗi sản phẩm đang dùng một trường `image`; chưa có gallery.
- `src/client/pages/home.js` xử lý trang storefront, chi tiết sản phẩm, đăng nhập và đăng ký qua hash route. Giỏ là panel/drawer trên trang, không phải route riêng.
- `src/client/components/storefront-page.js` ghép hero, nội dung, danh mục, danh sách sản phẩm, tư vấn setup và footer. `src/client/components/product-detail.js` hiện chỉ render một ảnh.
- Giá chỉ hiển thị ở chi tiết sản phẩm. Giỏ giới hạn số lượng theo tồn kho. Hai điều kiện này phải được giữ trong thiết kế mới.
- Bộ lọc/sale có plan riêng. Không tạo thêm trang admin hoặc trigger sale trong luồng UI/catalog này.

## Hướng tuyển chọn sản phẩm

Lấy một sản phẩm chủ lực mỗi cụm để làm pilot; chỉ mở rộng khi đã xác nhận đúng SKU/phiên bản, thông tin có nguồn và gallery đủ dùng. “Premium” ở đây là tiêu chí tuyển chọn của catalog, không phải tuyên bố khách quan rằng sản phẩm là tốt nhất.

| Cụm | Sản phẩm pilot | Tình trạng asset |
| --- | --- | --- |
| Bề mặt kính / mousepad tốc độ | WALLHACK SP-005 Black | Có ảnh top-down 1254×1254 PNG trong bộ cũ; thiếu các góc chéo, cạnh kính và bề mặt cận. Chưa tính là gallery hoàn chỉnh. |
| Bàn phím thi đấu | Wooting 80HE+ | Đã lưu 5 PNG chính hãng: hero, núm xoay, LED bar, case hợp kim kẽm, switch. |
| Bàn nâng hạ / desk system | Secretlab MAGNUS Pro | Đã lưu 5 PNG chính hãng: các góc bàn màu đen/trắng và bảng điều khiển. |
| Ghế công thái học | Herman Miller Aeron | Đã lưu 7 PNG chính hãng: ảnh sản phẩm ở bối cảnh văn phòng, góc sau và các màu/góc nhìn. |

Độ phân giải không đồng đều: Aeron đạt cạnh dài 2160 px trở lên; Wooting có ba ảnh từ 1920 px và hai ảnh chi tiết 1300×1476; gallery tĩnh Secretlab lấy được trong lượt này chỉ 1158–1370 px. Vì vậy ảnh Secretlab hiện là bản preview/secondary, chưa đạt mục tiêu dùng làm hero tràn khung. Không phóng ảnh lên; cần tìm original lớn hơn trước khi dùng ảnh đó làm hero.

Chi tiết filename, kích thước, URL ảnh nguồn và ghi chú quyền dùng nằm trong `public/assets/images/products/premium-phase1/README.md`.

## Hướng thiết kế

- Ưu tiên ảnh sản phẩm lớn, bố cục có khoảng thở và chữ ngắn; nền ảnh chọn theo màu/chất liệu từng sản phẩm để giữ được cạnh kính, kim loại, nhựa và lưới ghế.
- Dùng ảnh macro vật liệu xen với ảnh toàn sản phẩm và ảnh đặt trong bối cảnh. Ánh sáng có thể tương phản theo tinh thần WALLHACK nhưng giao diện và nhận diện phải riêng.
- Giữ điều hướng gọn theo các cụm sản phẩm có hàng; không phô cả 20 danh mục khi catalog chỉ có vài sản phẩm được tuyển chọn.
- Thẻ sản phẩm tập trung tên, cụm, vật liệu/điểm khác biệt có nguồn và trạng thái tồn. Không hiện giá trên trang danh sách.
- Trang chi tiết là nơi dành cho gallery, mô tả, thông số có nguồn, giá tham khảo và tồn kho. Dòng ghi nguồn giá tiếp tục thể hiện đó là giá tham khảo.
- Không tự thêm đánh giá, chứng nhận, thông số hoặc lời khẳng định “tốt nhất” nếu không có nguồn tương ứng.

## Sơ đồ UI đề xuất

| Khu vực | Nội dung | Giữ nguyên/điều kiện |
| --- | --- | --- |
| Storefront `#overview` | Hero theo câu chuyện setup; lối vào 4 cụm; khu sản phẩm được tuyển chọn; nội dung tư vấn hiện có | Tận dụng trang/anchor hiện tại trước, chưa cần thêm router hoặc framework. |
| Danh sách `#featured` | Ít sản phẩm hơn, card đồng nhất, ảnh rõ vật liệu, liên kết chi tiết | Không hiện giá. Khi implement lọc, dùng plan lọc riêng để tránh tạo hai bộ state. |
| Trang `#/product/:slug` | Gallery nhiều ảnh, lựa chọn thumbnail có bàn phím, mô tả, thông số/nguồn, tồn và nút thêm giỏ | Chỉ trang này hiện giá. Ảnh lỗi phải có fallback; thiếu gallery thì dùng `image` cũ. |
| Giỏ hàng | Tên, ảnh nhỏ, số lượng và tồn khả dụng | Không hiện giá; không cho tăng vượt tồn hiện tại. |
| `#/login`, `#/register` | Giữ luồng tài khoản hiện có | Không nằm trong đợt tái cấu trúc hình ảnh. |

## Quy ước gallery và asset

- Mục tiêu tối thiểu: 4 ảnh hữu ích mỗi sản phẩm; ưu tiên hero 3/4, góc còn lại hoặc mặt sau, macro chất liệu/cạnh, chi tiết cấu tạo, và ảnh có bối cảnh khi nguồn hãng có.
- Chỉ lấy đúng SKU/phiên bản đã chọn từ trang hãng hoặc thư viện báo chí chính hãng. Không trộn ảnh của màu, size hoặc thế hệ khác nếu không ghi rõ variant.
- Ưu tiên ảnh gốc cạnh dài từ 1600 px trở lên. Không phóng ảnh nhỏ, không cắt mất chi tiết và không tăng nét giả. Nếu nguồn chỉ có ảnh thấp hơn thì đánh dấu thiếu chất lượng thay vì nội suy.
- Lưu output PNG trong `public/assets/images/products/<product>/`. Chuyển sang PNG không làm tăng chi tiết của ảnh JPEG/WebP; lượt này giữ nguyên kích thước và raster đã giải mã, không crop/resize.
- Lưu alt text mô tả đúng góc/chất liệu, vai trò ảnh, trang nguồn, URL file nguồn, ngày lấy, định dạng/kích thước gốc, kích thước PNG và tình trạng quyền trong manifest.
- Ảnh sản phẩm vẫn thuộc hãng. Dùng cho đồ án môn học theo lựa chọn của người dùng; không ghi là giấy phép mở hoặc quyền tái phân phối. Trước khi public/đưa sang dự án thương mại cần xác minh quyền sử dụng riêng.
- PNG ảnh chụp có thể nặng. Bộ mới hiện khoảng 25 MB; khi nối UI cần lazy-load ảnh gallery ngoài khung nhìn, không tải cả gallery từ đầu. Không đổi sang định dạng mất dữ liệu nếu chưa chốt lại yêu cầu PNG.

## Các phase dự kiến

### Phase 0 — Khóa danh mục pilot

1. Xác nhận 4 cụm và đúng phiên bản/màu cần bán hoặc giới thiệu.
2. Với mỗi sản phẩm, lưu nguồn giá/spec và phân biệt giá tham khảo với giá bán của shop.
3. Duyệt quyền dùng ảnh cho phạm vi đồ án; xác định nơi sẽ trình bày/public trước khi dùng asset ngoài phạm vi môn học.
4. Chọn số lượng sản phẩm mỗi cụm. Đề xuất bắt đầu với 1 sản phẩm đại diện/cụm để làm UI mẫu.

**Kết quả:** catalog pilot và nguồn thông tin được chốt trước khi đổi dữ liệu.

### Phase 1 — Hoàn thành bộ asset

1. Dùng 17 PNG đã gom cho Wooting, Secretlab và Herman Miller.
2. Tìm gallery tĩnh chính hãng hoặc cách trích xuất ảnh từ model chính hãng của WALLHACK; không biến model 3D thành ảnh giả hay tự dựng ảnh sản phẩm.
3. Mỗi SKU đạt tối thiểu 4 góc hữu ích, đúng biến thể, ảnh sắc nét và có manifest đầy đủ.
4. Chốt cách quản lý ảnh lớn cho trang: tải ảnh hero trước, phần còn lại lazy-load.

**Kết quả:** gallery nguồn rõ cho cả 4 cụm, chưa gắn vào product data.

### Phase 2 — Tái cấu trúc catalog

1. Chốt danh mục hoạt động tương ứng với các cụm đã tuyển chọn; chỉ bỏ danh mục cũ sau khi đã xác nhận không còn sản phẩm cần giữ.
2. Bổ sung gallery có alt/role vào catalog. Giữ `image` như fallback để dữ liệu cũ và sản phẩm chưa có gallery không làm vỡ UI.
3. Không thêm endpoint server nếu gallery chỉ là mảng dữ liệu tĩnh trong JSON Server hiện tại.
4. Không đổi giá, currency, stock hoặc semantics sale trong phase này.

### Phase 3 — Tái cấu trúc UI

1. Sắp lại storefront thành hero, chọn cụm và các sản phẩm được tuyển chọn; tận dụng anchors hiện tại trước khi cân nhắc route mới.
2. Tạo gallery chi tiết với thumbnail, ảnh chính, alt text và trạng thái ảnh hỏng; khởi tạo/dọn event listener theo pattern cleanup trong `home.js`.
3. Giữ giỏ và tài khoản chạy như hiện tại; thẻ không hiện giá, giá chỉ nằm trong trang chi tiết.
4. Tách logic gallery thành `src/client/features/product-gallery.js` nếu cần tương tác, thay vì nhồi xử lý vào component render.

### Phase 4 — Tiêu chí nghiệm thu

- Chỉ sản phẩm đã qua danh sách tuyển chọn xuất hiện trong cụm đang hoạt động; không để link danh mục rỗng.
- Mỗi sản phẩm pilot có ít nhất 4 ảnh đúng phiên bản, PNG, alt mô tả được nội dung và nguồn kiểm tra được.
- Gallery dùng được bằng chuột và bàn phím; ảnh đầu tiên hiển thị khi gallery thiếu hoặc một file bị lỗi.
- Trang danh sách/giỏ không hiện giá; trang chi tiết hiện giá tham khảo kèm nguồn như contract hiện tại.
- Hết hàng vẫn hiển thị trạng thái đúng; thao tác giỏ không vượt tồn.
- Kiểm tra màn hình hẹp, ảnh portrait/landscape, PNG có nền trong suốt và ảnh bị lỗi tải.
- Tải trang ban đầu không fetch toàn bộ gallery; các ảnh ngoài màn hình được lazy-load.

## File dự kiến khi bắt đầu implement

- UI: `src/client/components/hero.js`, `content-sections.js`, `products.js`, `product-detail.js`, `storefront-page.js`, `navigation.js`.
- Tương tác gallery: `src/client/features/product-gallery.js`; nối lifecycle tại `src/client/pages/home.js`.
- Catalog: `src/client/data/catalog.js`, `src/server/data/db.json`.
- Asset và nguồn: `public/assets/images/products/`.
- Lọc/sale: tiếp tục theo `docs/phase-next-filter-sale-plan.md`, tránh trùng logic và giữ nguyên quyết định trigger do admin setup.

## Chưa xác minh / việc còn lại

- Gallery WALLHACK SP-005 còn thiếu 3+ ảnh tĩnh. Trang chính hãng hiển thị model tương tác; endpoint JSON sản phẩm trực tiếp trả 403 trong lần khảo sát này. Đây là giới hạn lần lấy hiện tại, không kết luận hãng không có ảnh khác.
- Chưa xác minh giấy phép mở hay văn bản cho phép tái phân phối của 3 hãng đã tải. Manifest ghi rõ nguồn và phạm vi đồ án.
- Chưa sửa catalog/UI và chưa chạy kiểm tra ứng dụng trong lượt tạo plan/asset này.
