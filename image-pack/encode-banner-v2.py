"""Export banner photos and a crop preview; record native versus exported sizes."""
from io import BytesIO
import json
from pathlib import Path
import shutil

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parent
PACK = ROOT / "banner-v2"
PUBLIC = ROOT.parent / "public/assets/images/photos"


def encode(image, fmt, quality):
    for chosen in range(quality, 59, -1):
        buffer = BytesIO()
        options = {"quality": chosen}
        if fmt == "JPEG":
            options.update(optimize=True, progressive=True, subsampling=2)
        else:
            options.update(method=6)
        image.save(buffer, format=fmt, **options)
        if buffer.tell() < 500_000:
            return buffer.getvalue(), chosen
    raise RuntimeError("Image exceeds size budget")


sources = json.loads((PACK / "sources.json").read_text(encoding="utf-8"))
PACK.mkdir(exist_ok=True)
rows = []
sheet = Image.new("RGB", (1296, 1360), "#f3f2ee")
draw = ImageDraw.Draw(sheet)
font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 26)
for index, (style, source) in enumerate(sources.items()):
    raw = ImageOps.exif_transpose(Image.open(source)).convert("RGB")
    image = ImageOps.fit(raw, (1920, 1080), method=Image.Resampling.LANCZOS)
    for fmt, extension, quality in [("JPEG", "jpg", 86), ("WEBP", "webp", 84)]:
        name = f"hero-{style}-v2.{extension}"
        data, chosen = encode(image, fmt, quality)
        path = PACK / name
        path.write_bytes(data)
        with Image.open(path) as check:
            check.load()
            assert check.size == (1920, 1080) and check.format == fmt
            assert not check.getexif()
        if extension == "webp":
            shutil.copy2(path, PUBLIC / name)
        rows.append({"file": name, "format": fmt, "bytes": len(data),
                     "quality": chosen, "width": 1920, "height": 1080,
                     "native_width": raw.width, "native_height": raw.height,
                     "upscaled": raw.width < 1920})
    x, y = (index % 2) * 648, (index // 2) * 680
    focus = {"japandi": 0.25, "industrial": 0.25, "gaming": 0.75, "biophilic": 0.85}[style]
    crop = ImageOps.fit(image, (624, 624), method=Image.Resampling.LANCZOS,
                       centering=(focus, 0.5))
    sheet.paste(crop, (x + 12, y + 12))
    draw.text((x + 12, y + 645), style.title(), font=font, fill="#161616")
sheet.save(PACK / "preview.jpg", quality=88, optimize=True, progressive=True)
(PACK / "verification.json").write_text(json.dumps(rows, indent=2) + "\n", encoding="utf-8")
print(json.dumps(rows, indent=2))
