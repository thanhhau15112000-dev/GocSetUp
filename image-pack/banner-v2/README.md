# Banner v2

Bộ v2 ban đầu cho hero: **Japandi → Industrial → Gaming → Biophilic**. Hiện chỉ giữ Japandi v2; ba ảnh còn lại được thay bằng v3 (xem `../banner-v3/README.md`).

Chọn bốn style theo sự khác biệt về vật liệu và ánh sáng: gỗ sáng/đèn giấy, gỗ sẫm/kim loại, ánh sáng cyan/thiết bị gaming, và cây xanh/tường sage. Các style còn lại của bộ cũ không nằm trong carousel mới.

Ảnh mới chụp chéo và gần mặt bàn, tập trung vào thiết bị thay vì ghế/tường trống. Tông trung tính và phần cứng đen phù hợp giao diện app đen/trắng. Điểm neo ảnh được chọn riêng trong `src/client/components/hero.js`: Japandi/Industrial 25%, Gaming 75%, Biophilic 85%, để đèn, case máy và cây vẫn xuất hiện khi banner cắt gần vuông/dọc.

## File và dung lượng

- `hero-*-v2.jpg`: bốn JPG 1920×1080, khoảng 263–317 KB, chất lượng 86, progressive, tối ưu và bỏ EXIF.
- `hero-*-v2.webp`: bốn WebP 1920×1080, khoảng 139–196 KB, chất lượng 84. Tổng bộ WebP khoảng 681 KB. Đây là định dạng app đang tải từ `public/assets/images/photos/`.
- `preview.jpg`: xem nhanh bố cục cắt gần vuông theo điểm neo của từng ảnh.
- `prompts.md`, `sources.json`, `verification.json`: prompt, nguồn đầu ra công cụ và thông số thực tế.
- `app-desktop.jpg`: ảnh chụp giao diện trong lượt kiểm tra v2, trước khi điều chỉnh điểm neo. Ảnh chụp giao diện hiện tại nằm ở `../banner-v3/`.
- `../encode-banner-v2.py`: script xuất/nén lại từ ảnh gốc.

Ảnh gốc công cụ là 1672×941; bản 1920×1080 được phóng bằng Lanczos, không phải native 4K. Các ảnh giữ cùng góc máy và khung phòng về mặt thị giác, không khóa từng pixel. Đã xem cả bốn ảnh: không có người, chữ đọc được hoặc logo nhận diện được.

## Kiểm tra

`npm run build` và `node --check src/client/components/hero.js` qua. Browser tải đủ bốn ảnh, chấm chuyển đúng nhãn và chỉ một slide/chấm hoạt động. Đã xem ở desktop 1440×900 và mobile 375×812; mobile không tràn ngang. Nhịp 5 giây, crossfade và các quy tắc giảm chuyển động/dừng carousel dùng implementation hiện có; lượt này chỉ thay danh sách ảnh, điểm neo và thông tin ảnh.

Bộ cũ được giữ lại. Việc hợp gu thiết kế là đánh giá thị giác; cần phản hồi của người dùng sau khi xem trực tiếp.
