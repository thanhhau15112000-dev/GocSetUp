# Image pack: bộ ảnh góc setup (bàn giao)

## Bộ đang dùng cho carousel: Japandi v2 và ba ảnh v3

Carousel dùng **Japandi, Industrial, Gaming, Biophilic**. Giữ Japandi v2; Industrial, Gaming và Biophilic được chỉnh ở v3 theo yêu cầu ánh sáng, màu và vật liệu thực tế hơn. App dùng bốn WebP 1920×1080 khoảng 139–228 KB/ảnh. Xem `banner-v3/README.md`, `banner-v3/preview.jpg` và `banner-v3/prompts.md`.

Phần dưới ghi lại bộ 11 ảnh góc chính diện trước đó; bộ này đã được thay trong hero bằng banner-v2.

## Bộ sinh lại ngày 2026-10-14

- Đã có đủ 11 tên file trong `deliver/`: khung phòng và 10 style, JPG 1920×1080.
- `deliver/high-res/` chứa cùng 11 ảnh ở 2560×1440. Mọi JPG ở cả hai bộ đều dưới 500.000 byte.
- Sinh bằng built-in `image_gen`, từng style riêng từ cùng khung phòng mới; không dùng ảnh mẫu trên Pexels/Unsplash làm đầu ra.
- **Giới hạn độ phân giải:** công cụ trả ảnh gốc 1672×941. Cả hai bộ được phóng bằng Lanczos; bộ 2560×1440 không phải ảnh chi tiết native 4K. Số liệu gốc và cờ `upscaled` có trong `verification.json`.
- Nén JPEG progressive, tối ưu bảng mã, lấy mẫu màu 4:2:0, chất lượng tối đa 88 và bỏ EXIF. Mục tiêu là cân bằng độ rõ với dung lượng, không dùng hết 500 KB nếu không cần.
- `preview.jpg`: xem nhanh đủ 10 style. `generated-prompts.md`: prompt sinh lại và prompt sửa chữ/logo. `sources.json`: đường dẫn đầu ra gốc của công cụ. `optimize.py`: xuất lại hai bộ và kiểm tra định dạng/kích thước/dung lượng.
- Đã xem từng ảnh: không có người, không có chữ đọc được hoặc logo nhận diện được; các dấu chữ phát hiện ở Minimalist, Industrial, Retro, Studio, Dark Academia và Developer đã được sửa bằng công cụ sinh ảnh. Cửa sổ trái, góc máy chính diện và vị trí ghế được giữ; kích thước bàn và một số đồ vật có sai lệch nhỏ giữa style, không phải khóa hình học từng pixel.
- Phạm vi bàn giao là bộ ảnh trong `image-pack/`. Chưa thay ảnh đang chạy ở `public/assets/images/photos/` hoặc thêm slide vào carousel; chưa kiểm lại hero ở desktop/mobile với bộ ảnh mới.

Các mục dưới đây mô tả brief ban đầu; trạng thái Canva là lịch sử trước lần sinh lại này.

## Mục tiêu

Có đủ bộ ảnh thực tế (photorealistic) của cùng một góc phòng, mỗi ảnh một phong cách setup, để dùng cho carousel ở trang chủ của Góc Setup (và sau này cho bước chọn phong cách ở trang Tư vấn).

## Trong thư mục này

| Đường dẫn | Nội dung |
|---|---|
| `prompts.md` | Prompt cho khung phòng và 10 style, kèm link ảnh mẫu cho từng style, trạng thái từng ảnh |
| `reference/` | Ảnh đã được chấp nhận (khung + 4 style). Dùng làm chuẩn về góc máy, ánh sáng, độ chi tiết và dùng `frame.jpg` làm ảnh tham chiếu để sinh các style khác |
| `deliver/` | Nơi bỏ file kết quả. `EXPECTED_FILES.txt` liệt kê 11 tên file cần có |

## Việc cần làm

1. Sinh `frame.jpg` nếu muốn làm lại từ đầu (hoặc dùng luôn `reference/frame.jpg`).
2. Với mỗi style trong `prompts.md`: dán câu chung + prompt riêng, đính kèm `frame.jpg` làm ảnh tham chiếu, sinh ảnh 16:9.
3. Xuất JPG 1920x1080, đặt tên đúng như `deliver/EXPECTED_FILES.txt`, bỏ vào `deliver/`.
4. Style nào đã có trong `reference/` mà chất lượng chưa ưng thì làm lại; không bắt buộc làm lại nếu đạt tiêu chí bên dưới.

## Tiêu chí đạt

- JPG 1920x1080, mỗi file dưới khoảng 500 KB.
- Cùng một phòng ở mọi ảnh: cùng góc máy, cửa sổ bên trái, vị trí bàn và ghế. Chỉ phong cách và đồ đạc thay đổi.
- Rõ nét, không mờ, không chữ, không logo, không người.
- Mỗi style nhận ra ngay bằng mắt (màu, ánh sáng, đồ vật đặc trưng như trong `prompts.md`).
- Dùng đúng tên style: Rustic, Gaming, Minimalist, Studio, Japandi, Industrial, Retro, Biophilic, Dark Academia, Developer.

## Lưu ý đã biết

- Canva sinh ảnh được nhưng công cụ của Claude không tải được bản đầy đủ nên phải đi vòng qua một design tạm (xem cuối `prompts.md`). Dùng công cụ sinh ảnh khác nếu thuận tiện hơn (Midjourney, Gemini và các công cụ tương tự), miễn có ảnh tham chiếu để giữ cùng khung phòng.
- Banner đen carbon từng thử đã bị loại, không cần làm lại.
- Ảnh mẫu ở link trong `prompts.md` chỉ để tham khảo phong cách, không đưa vào project. Kiểm tra giấy phép từng ảnh nếu dùng lại.

## Sau khi có ảnh (phía code)

1. Chép các file đạt vào `public/assets/images/photos/` (ghi đè nếu cùng tên).
2. Thêm slide mới vào mảng `heroSlides` trong `src/client/components/hero.js`: `{ src, label, alt }`, `label` đúng tên style.
3. Mở trang chủ: carousel tự chạy 5 giây một ảnh, bấm chấm để chuyển. Kiểm tra ảnh không mờ ở 1280px và 375px.
