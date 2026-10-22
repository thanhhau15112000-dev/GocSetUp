"""Encode the three refined banner photos and preview them beside Japandi v2."""
from io import BytesIO
import json
from pathlib import Path
import shutil

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parent
PACK = ROOT / "banner-v3"
PUBLIC = ROOT.parent / "public/assets/images/photos"
sources = json.loads((PACK / "sources.json").read_text(encoding="utf-8"))
assert set(sources) == {"industrial", "gaming", "biophilic"}
report = []
for style, source in sources.items():
    original = ImageOps.exif_transpose(Image.open(source)).convert("RGB")
    image = ImageOps.fit(original, (1920, 1080), method=Image.Resampling.LANCZOS)
    for fmt, extension, quality in [("JPEG", "jpg", 86), ("WEBP", "webp", 84)]:
        for chosen in range(quality, 59, -1):
            buffer = BytesIO()
            options = ({"optimize": True, "progressive": True, "subsampling": 2}
                       if fmt == "JPEG" else {"method": 6})
            image.save(buffer, format=fmt, quality=chosen, **options)
            if buffer.tell() < 500_000:
                break
        else:
            raise RuntimeError("Cannot meet compression budget")
        output = PACK / f"hero-{style}-v3.{extension}"
        output.write_bytes(buffer.getvalue())
        with Image.open(output) as check:
            check.load()
            assert check.size == (1920, 1080) and check.format == fmt
            assert not check.getexif()
        if extension == "webp":
            shutil.copy2(output, PUBLIC / output.name)
        report.append({"file": output.name, "format": fmt,
                       "width": 1920, "height": 1080,
                       "bytes": output.stat().st_size, "quality": chosen,
                       "native_width": original.width, "native_height": original.height,
                       "upscaled": original.width < 1920})
(PACK / "verification.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
sheet = Image.new("RGB", (1296, 1360), "#f3f2ee")
draw = ImageDraw.Draw(sheet)
font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 26)
for index, (style, focus) in enumerate([("japandi", .25), ("industrial", .25),
                                       ("gaming", .75), ("biophilic", .85)]):
    version = 2 if style == "japandi" else 3
    source = PUBLIC / f"hero-{style}-v{version}.webp"
    crop = ImageOps.fit(Image.open(source), (624, 624),
                        method=Image.Resampling.LANCZOS, centering=(focus, .5))
    x, y = (index % 2) * 648, (index // 2) * 680
    sheet.paste(crop, (x + 12, y + 12))
    draw.text((x + 12, y + 645), style.title(), font=font, fill="#161616")
sheet.save(PACK / "preview.jpg", quality=88, optimize=True, progressive=True)
print(json.dumps(report, indent=2))
