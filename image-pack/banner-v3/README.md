# Banner v3

Giữ Japandi v2; chỉnh Industrial, Gaming và Biophilic từ ảnh v2 tương ứng. Thứ tự carousel vẫn là Japandi → Industrial → Gaming → Biophilic.

- Industrial: đèn bàn có chao, ánh sáng ấm cục bộ, phản xạ cửa sổ trên màn hình, mặt gỗ và da có dấu sử dụng nhẹ.
- Gaming: giảm ánh cyan phủ toàn cảnh, thêm ánh sáng phòng ấm và đổi wallpaper sang cảnh biển đêm.
- Biophilic: phản xạ màn hình, mép vải không đều và lá cây có biến thiên để giảm cảm giác dàn dựng hoàn hảo.

Đây vẫn là ảnh AI. Đã xem ảnh và không thấy người, chữ đọc được hoặc logo nhận diện được; mức độ thực tế và hợp gu cần người dùng đánh giá trực tiếp. Khung phòng và góc máy được giữ về thị giác, không khóa hình học từng pixel.

## File và thông số

| Style | WebP app tải | JPG bàn giao |
|---|---:|---:|
| Industrial | 199.962 byte | 325.296 byte |
| Gaming | 150.562 byte | 266.943 byte |
| Biophilic | 228.180 byte | 351.135 byte |

Các file đều 1920×1080, dưới 500.000 byte và không có EXIF. Ảnh gốc công cụ là 1672×941; đầu ra được phóng bằng Lanczos, không phải native 4K. WebP chất lượng 84/method 6; JPEG chất lượng 86/progressive/optimize.

`preview.jpg` chứa cả bốn style đang dùng, cắt gần vuông theo điểm neo của banner. `prompts.md` ghi prompt thực tế, `sources.json` ghi đường dẫn ảnh gốc và `verification.json` ghi thông số. Script `../encode-banner-v3.py` xuất lại file và copy ba WebP vào `public/assets/images/photos/`.

Trong `src/client/components/hero.js`, đổi đường dẫn ảnh trong `heroSlides` để nối vào carousel. Japandi vẫn dùng `hero-japandi-v2.webp`, ba ảnh còn lại dùng `hero-*-v3.webp`. Điểm neo lần lượt là 25%, 25%, 75%, 85% để giữ chi tiết chính khi banner cắt dọc.

## Kiểm tra

Build CSS và kiểm tra cú pháp hero đã qua. Browser tải đủ bốn ảnh, các chấm chuyển đúng nhãn và chỉ một slide/chấm hoạt động. Đã xem desktop 1440×900 và mobile 375×812, không tràn ngang. `app-desktop.jpg` và `app-mobile.jpg` là ảnh chụp giao diện. Lượt này giữ logic carousel hiện có; không kiểm lại toàn bộ các tình huống tab ẩn/giảm chuyển động.
