"""Build launcher icons from the original Academy mark using Pillow 13.0.0."""
import argparse
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "public/icons"
NAVY = (0, 16, 42)
OUTPUTS = {"192.png": (192, .65), "512.png": (512, .65),
           "maskable.png": (512, .55), "apple-touch.png": (180, .65)}


def visible(image):
    return Image.frombytes("L", image.size, bytes(
        255 if max(r, g, b) > 105 and alpha > 127 else 0
        for r, g, b, alpha in image.convert("RGBA").get_flattened_data()
    ))


def icon(mark, size, width):
    left, top, right, bottom = visible(mark).getbbox()
    margin = 6
    crop = mark.crop((left - margin, top - margin, right + margin, bottom + margin))
    fade = Image.new("L", crop.size)
    fade.putdata([min(255, int(255 * min(x, y, crop.width-1-x, crop.height-1-y) / margin))
                  for y in range(crop.height) for x in range(crop.width)])
    scale = size * width / (right - left)
    dims = round(crop.width * scale), round(crop.height * scale)
    base = Image.new("RGB", (size, size), NAVY)
    base.paste(crop.resize(dims, Image.Resampling.LANCZOS), ((size-dims[0])//2, (size-dims[1])//2),
               fade.resize(dims, Image.Resampling.LANCZOS))
    return base


def preview(before, after, destination):
    background = Image.new("RGB", (672, 474), "#E8EEF6")
    draw = ImageDraw.Draw(background)
    font = ImageFont.load_default(size=16)
    for row, (label, images) in enumerate([("Before", before), ("After", after)]):
        for column, mask_type in enumerate(["Square", "Circle", "Rounded square"]):
            image = images[column == 1].resize((168, 168), Image.Resampling.LANCZOS)
            mask = Image.new("L", image.size, 0)
            border = ImageDraw.Draw(mask)
            if mask_type == "Circle":
                border.ellipse((0, 0, 167, 167), fill=255)
            else:
                border.rounded_rectangle((0, 0, 167, 167), radius=28 if column == 2 else 0, fill=255)
            x, y = column * 224 + 28, row * 226 + 56
            background.paste(image, (x, y), mask)
            draw.text((x, y-32), label + " · " + mask_type, fill="#07192f", font=font)
    background.save(destination, optimize=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--before", type=Path)
    parser.add_argument("--preview", type=Path)
    options = parser.parse_args()
    mark = Image.open(ROOT / "public/assets/branding/academy-mark.webp").convert("RGB")
    for name, (size, width) in OUTPUTS.items():
        result = icon(mark, size, width)
        silhouette = visible(result)
        x0, y0, x1, y1 = silhouette.getbbox()
        assert abs((x0+x1)/2-size/2) <= 2 and abs((y0+y1)/2-size/2) <= 2
        if name == "maskable.png":
            assert all((x+.5-size/2)**2+(y+.5-size/2)**2<=(size*.4)**2
                       for y in range(size) for x in range(size) if silhouette.getpixel((x, y)))
        result.save(ICONS / name, optimize=True)
    if options.before and options.preview:
        names = ("512.png", "maskable.png")
        preview([Image.open(options.before / n) for n in names], [Image.open(ICONS / n) for n in names], options.preview)
