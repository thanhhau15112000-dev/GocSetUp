# Prompt sinh ảnh cho Góc Setup

## Cập nhật 2026-10-14

Đủ khung + 10 style đã được sinh lại bằng built-in `image_gen` và lưu trong `deliver/` (1920×1080) cùng `deliver/high-res/` (2560×1440), mỗi JPG dưới 500.000 byte. Prompt thực hiện và các bản sửa nằm trong `generated-prompts.md`; số đo nằm trong `verification.json`. Ảnh gốc 1672×941, các bản bàn giao được phóng bằng Lanczos. Bảng và ghi chú Canva dưới đây ghi lại bộ cũ, không phản ánh tình trạng của bộ bàn giao mới.

Quy trình: sinh `frame.jpg` trước, rồi dùng nó làm ảnh tham chiếu (image reference / image-to-image) cho mọi style để giữ cùng một khung phòng. Tất cả ảnh 16:9, photorealistic, xuất JPG 1920x1080, đặt vào `public/assets/images/photos/`.

## Hiện trạng

| Style | File | Trạng thái |
|---|---|---|
| Khung phòng trống | `frame.jpg` | có |
| Rustic (mộc) | `style-rustic.jpg` | có, đang dùng ở carousel hero và footer |
| Gaming | `style-gaming.jpg` | có, carousel |
| Minimalist (tối giản) | `style-minimalist.jpg` | có, carousel |
| Studio (content creator) | `style-studio.jpg` | có, carousel |
| Japandi | `style-japandi.jpg` | chưa có file (đã sinh ở Canva, media id `MAHX6y91gpk`, chưa tải) |
| Industrial | `style-industrial.jpg` | chưa có file (Canva, media id `MAHX6wKQWoI`, chưa tải) |
| Retro | `style-retro.jpg` | chưa sinh (hết credit Canva) |
| Biophilic | `style-biophilic.jpg` | chưa sinh |
| Dark Academia | `style-dark-academia.jpg` | chưa sinh |
| Developer | `style-developer.jpg` | chưa sinh |

Thêm ảnh mới vào carousel: thêm một dòng vào mảng `heroSlides` trong `src/client/components/hero.js` (`src`, `label`, `alt`).

## Khung góc setup (`frame.jpg`)

> Photorealistic interior photograph of an empty home-office corner, straight-on eye-level view: a plain desk against a light neutral wall, bare empty desk surface, one simple chair pushed in, a window on the left with soft natural daylight, light wooden floor, clean and uncluttered, no decorations, no electronics, neutral color palette, professional real-estate photography, sharp, natural lighting, wide 16:9.

## Câu chung cho mọi style

Dán ở đầu mỗi prompt style, kèm `frame.jpg` làm ảnh tham chiếu:

> Restyle this exact room. Keep the same room layout, camera angle, window position, wall, floor, desk position and chair as the reference image. Photorealistic interior photography, 16:9, sharp, no text, no logos, no people.

## Các style

Mỗi style: prompt riêng (dán sau câu chung) và ảnh mẫu tham khảo (Pexels/Unsplash, kiểm tra giấy phép từng ảnh trước khi dùng thương mại).

1. **Rustic** (`style-rustic.jpg`)
   > Add a solid wood desk top with visible grain, a slim monitor, a wooden-tone keyboard, a felt desk mat, a warm wooden desk lamp, a potted plant, a small wooden shelf with books on the wall, a framed print, natural warm daylight and warm lamp glow. Cozy.
   - Mẫu: https://www.pexels.com/photo/wooden-desk-and-chair-on-a-home-office-room-10099172/ · https://unsplash.com/photos/home-office-workspace-with-wooden-desk-TlRQin0iwjE

2. **Gaming** (`style-gaming.jpg`)
   > Make the room dim with curtains drawn. Add an ultrawide curved monitor, RGB backlit mechanical keyboard, large black mouse pad with a gaming mouse, a PC tower with glass side and RGB fans, headphones on a stand, LED strip lights in purple and cyan along the wall, a black gaming chair. Moody lighting.
   - Mẫu: https://www.pexels.com/photo/modern-gaming-desk-setup-with-rgb-lighting-30469973/ · https://www.pexels.com/photo/gaming-space-on-a-room-4317157/

3. **Minimalist** (`style-minimalist.jpg`)
   > Add only a few items: a slim silver monitor, a white wireless keyboard and mouse, one small ceramic plant pot, one simple desk lamp, a single framed minimal print. Everything white, light grey and soft wood, lots of empty space, bright soft daylight. Calm.
   - Mẫu: https://www.pexels.com/photo/modern-minimalist-home-office-desk-setup-30047570/ · https://www.pexels.com/photo/a-white-desk-with-a-chair-and-a-lamp-16618328/

4. **Studio** (content creator, `style-studio.jpg`)
   > Add dual monitors, a microphone on a boom arm, a ring light, a webcam, a mechanical keyboard, over-ear headphones, acoustic foam panels on the wall, a soft warm key light, dark grey tones. Professional studio feel.
   - Mẫu: https://www.pexels.com/photo/modern-home-office-with-microphone-and-decor-31726549/ · https://unsplash.com/photos/camera-microphone-and-monitor-on-a-desk-HENZpJ-KWg0

5. **Japandi** (`style-japandi.jpg`)
   > Add a light oak desk with clean lines, a slim monitor, a linen-textured desk mat, a paper lantern style desk lamp, a ceramic vase with dried branches, a low wooden stool, a small woven basket, soft neutral beige and warm white tones. Serene and calm, soft natural daylight.
   - Mẫu: https://unsplash.com/s/photos/japandi · https://www.pexels.com/search/japandi/

6. **Industrial** (`style-industrial.jpg`)
   > Make the wall look like exposed red brick. Add a black steel and reclaimed wood desk, a monitor on a metal arm, an Edison bulb pendant lamp, a metal shelf with books and tools, a leather desk pad, dark metal accents, warm tungsten light mixed with window daylight.
   - Mẫu: https://www.pexels.com/photo/laptop-on-white-desk-beside-white-brick-wall-8092507/ · https://www.pexels.com/search/brick%20loft%20interior/

7. **Retro** (`style-retro.jpg`)
   > Add a beige CRT-style monitor and a classic beige mechanical keyboard, a retro desk phone, a vintage radio, pastel pink and teal accents, a wood-paneled wall section, a retro table lamp, vinyl records on a shelf. Warm nostalgic 1980s lighting.
   - Mẫu: https://www.pexels.com/photo/vintage-office-setup-with-retro-technology-33645139/ · https://unsplash.com/s/photos/vintage-office

8. **Biophilic** (nhiều cây, `style-biophilic.jpg`)
   > Add many healthy indoor plants (monstera, pothos hanging from a shelf, a small fern on the desk), a light wood desk, a slim monitor, a rattan desk organizer, a warm desk lamp, a green accent wall, plenty of natural daylight. Fresh and airy.
   - Mẫu: https://www.pexels.com/photo/modern-home-office-with-natural-light-and-plants-28461041/ · https://unsplash.com/photos/modern-home-office-desk-setup-with-computer-and-plants-xqh-RlfJVx4

9. **Dark Academia** (`style-dark-academia.jpg`)
   > Add deep green painted walls, a dark walnut desk, a brass banker's lamp with green shade, tall bookshelves full of old books, a leather desk pad, a small slim monitor, a globe, a framed vintage map. Warm moody low lighting, cozy scholarly atmosphere.
   - Mẫu: https://www.pexels.com/photo/lamp-illuminating-stack-of-books-and-potted-plant-lying-on-desk-in-darkness-16026769/ · https://unsplash.com/s/photos/dark-academia-library

10. **Developer** (`style-developer.jpg`)
    > Add two monitors showing dark-theme code editors, a compact mechanical keyboard, a laptop on a stand, a monitor light bar, a coffee mug, a small whiteboard with sticky notes on the wall, a cable management tray under the desk, headphones, neutral dark grey tones with subtle blue-white light.
    - Mẫu: https://www.pexels.com/photo/man-coding-on-pc-16129728/ · https://www.pexels.com/photo/a-man-sitting-at-a-desk-with-two-monitors-16323580/

## Ghi chú

- Ảnh Canva sinh trước đây (media id `MAHX6kD5N1I` khung, `MAHX6qMNpMA` rustic, `MAHX6ldGFl8` gaming, `MAHX6hl7rsA` minimalist, `MAHX6jrkVds` studio) được lấy qua một design tạm trong tài khoản Canva (id `DAHX6pkR4_A`, tên "Diagonal Layout of Black Keyboard and Mouse"). Xóa design này trong Canva khi không cần nữa.
- Canva báo hết credit sinh ảnh nên 4 style cuối (Retro, Biophilic, Dark Academia, Developer) chưa có.
