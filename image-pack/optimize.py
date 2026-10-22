"""Encode generated images as compact JPEGs; record any resolution upscaling."""
from io import BytesIO
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parent


def encode(image, budget):
    # Start at 88: avoid spending the entire budget on almost invisible differences.
    for quality in range(88, 59, -1):
        buffer = BytesIO()
        image.save(buffer, format="JPEG", quality=quality, subsampling=2,
                   optimize=True, progressive=True)
        if buffer.tell() < budget:
            return buffer.getvalue(), quality
    raise RuntimeError("Cannot meet size budget without excessive compression")


def main():
    sources = json.loads((ROOT / "sources.json").read_text(encoding="utf-8"))
    expected = (ROOT / "deliver" / "EXPECTED_FILES.txt").read_text().splitlines()
    if set(sources) != set(expected):
        raise RuntimeError("Source list must match all eleven expected filenames")
    report = []
    highres = ROOT / "deliver" / "high-res"
    highres.mkdir(exist_ok=True)
    for name in expected:
        image = ImageOps.exif_transpose(Image.open(sources[name])).convert("RGB")
        native = image.size
        if image.width < 1600 or image.height < 900:
            raise RuntimeError(f"{name}: native output too small: {native}")
        # Crop only the small excess around the 16:9 frame.
        width = min(image.width, int(image.height * 16 / 9))
        width -= width % 16
        height = width * 9 // 16
        x, y = (image.width - width) // 2, (image.height - height) // 2
        image = image.crop((x, y, x + width, y + height))
        for folder, target in [(ROOT / "deliver", (1920, 1080)),
                               (highres, (2560, 1440))]:
            rendered = image.resize(target, Image.Resampling.LANCZOS)
            data, quality = encode(rendered, 500_000)
            output = folder / name
            output.write_bytes(data)
            with Image.open(output) as check:
                check.load()
                assert check.format == "JPEG" and check.size == target
                assert not check.getexif()
            report.append({"file": str(output.relative_to(ROOT)),
                           "width": target[0], "height": target[1],
                           "bytes": len(data), "quality": quality,
                           "native_width": native[0], "native_height": native[1],
                           "upscaled": target[0] > native[0]})
    (ROOT / "verification.json").write_text(
        json.dumps(report, indent=2) + "\n", encoding="utf-8")
    styles = [name for name in expected if name != "frame.jpg"]
    sheet = Image.new("RGB", (2000, 532), "#f4f1eb")
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 21)
    for index, name in enumerate(styles):
        x, y = (index % 5) * 400, (index // 5) * 266
        thumbnail = Image.open(ROOT / "deliver" / name).resize(
            (384, 216), Image.Resampling.LANCZOS)
        sheet.paste(thumbnail, (x + 8, y + 8))
        label = name.removeprefix("style-").removesuffix(".jpg").replace("-", " ").title()
        draw.text((x + 8, y + 230), label, fill="#242321", font=font)
    sheet.save(ROOT / "preview.jpg", quality=90, optimize=True, progressive=True)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
