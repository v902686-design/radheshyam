"""Draws illustrated placeholder garment images for the sample catalogue (no stock photos needed)."""

import io
import math
import random

from PIL import Image, ImageDraw, ImageFilter

W, H = 900, 1200


def _hex(c: str) -> tuple[int, int, int]:
    c = c.lstrip("#")
    return tuple(int(c[i : i + 2], 16) for i in (0, 2, 4))  # type: ignore[return-value]


def _shade(rgb, f):
    return tuple(max(0, min(255, int(v * f))) for v in rgb)


def _textile(size, base, accent, motif, rng) -> Image.Image:
    w, h = size
    img = Image.new("RGB", size, base)
    d = ImageDraw.Draw(img)
    # subtle weave texture
    for y in range(0, h, 3):
        d.line([(0, y), (w, y)], fill=_shade(base, 0.96 if (y // 3) % 2 else 1.03))
    step = 70
    for yi, y in enumerate(range(20, h, step)):
        for x in range(20 + (yi % 2) * step // 2, w, step):
            if motif == "buta":
                d.ellipse([x - 7, y - 11, x + 7, y + 11], fill=accent)
                d.ellipse([x - 3, y - 18, x + 3, y - 10], fill=accent)
            elif motif == "jaal":
                d.polygon([(x, y - 16), (x + 16, y), (x, y + 16), (x - 16, y)], outline=accent, width=2)
                d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=accent)
            elif motif == "chikan":
                for a in range(0, 360, 60):
                    r = math.radians(a)
                    d.ellipse(
                        [x + 10 * math.cos(r) - 4, y + 10 * math.sin(r) - 4, x + 10 * math.cos(r) + 4, y + 10 * math.sin(r) + 4],
                        outline=accent,
                        width=2,
                    )
            elif motif == "bandhani":
                for dx, dy in ((0, 0), (12, 6), (-12, 6), (0, 14)):
                    d.ellipse([x + dx - 3, y + dy - 3, x + dx + 3, y + dy + 3], fill=accent)
            elif motif == "kalamkari":
                d.arc([x - 18, y - 18, x + 18, y + 18], 200, 340, fill=accent, width=3)
                d.ellipse([x - 5, y - 2, x + 5, y + 8], fill=accent)
            else:
                d.line([(x - 10, y), (x + 10, y)], fill=accent, width=2)
    return img


def _border(img, color, gold, top, height):
    d = ImageDraw.Draw(img)
    d.rectangle([0, top, img.width, top + height], fill=color)
    d.rectangle([0, top + 6, img.width, top + 12], fill=gold)
    d.rectangle([0, top + height - 12, img.width, top + height - 6], fill=gold)
    for x in range(10, img.width, 34):
        cy = top + height // 2
        d.polygon([(x, cy - 10), (x + 10, cy), (x, cy + 10), (x - 10, cy)], fill=gold)


def render(category: str, base_hex: str, accent_hex: str, motif: str, seed: int, variant: str = "lookbook") -> bytes:
    rng = random.Random(seed)
    base, accent = _hex(base_hex), _hex(accent_hex)
    gold = (212, 175, 55)
    bg_top, bg_bottom = ((248, 243, 236), (232, 222, 210)) if variant == "lookbook" else ((240, 236, 230), (240, 236, 230))
    canvas = Image.new("RGB", (W, H), bg_top)
    cd = ImageDraw.Draw(canvas)
    for y in range(H):
        t = y / H
        cd.line([(0, y), (W, y)], fill=tuple(int(bg_top[i] + (bg_bottom[i] - bg_top[i]) * t) for i in range(3)))

    if variant == "detail":
        swatch = _textile((W, H), base, accent, motif, rng)
        _border(swatch, _shade(base, 0.7), gold, H - 260, 140)
        return _save(swatch)

    fabric = _textile((W, H), base, accent, motif, rng)
    mask = Image.new("L", (W, H), 0)
    m = ImageDraw.Draw(mask)
    cx = W // 2
    if category == "SAREE":
        # Draped saree: pleats + pallu over shoulder
        m.polygon([(cx - 120, 260), (cx + 110, 240), (cx + 190, 1120), (cx - 230, 1120)], fill=255)
        m.polygon([(cx + 60, 180), (cx + 150, 170), (cx + 300, 760), (cx + 190, 780)], fill=255)
        _border(fabric, _shade(base, 0.65), gold, 1020, 100)
    elif category == "LEHENGA":
        m.rounded_rectangle([cx - 110, 160, cx + 110, 420], radius=40, fill=255)
        m.polygon([(cx - 120, 440), (cx + 120, 440), (cx + 330, 1130), (cx - 330, 1130)], fill=255)
        _border(fabric, _shade(base, 0.65), gold, 1030, 100)
    elif category == "ANARKALI":
        m.rounded_rectangle([cx - 105, 150, cx + 105, 430], radius=50, fill=255)
        m.polygon([(cx - 110, 420), (cx + 110, 420), (cx + 290, 1100), (cx - 290, 1100)], fill=255)
        m.polygon([(cx - 105, 180), (cx - 210, 560), (cx - 160, 580), (cx - 80, 260)], fill=255)
        m.polygon([(cx + 105, 180), (cx + 210, 560), (cx + 160, 580), (cx + 80, 260)], fill=255)
        _border(fabric, _shade(base, 0.7), gold, 1010, 80)
    else:  # KURTI / SUIT_SET
        m.polygon([(cx - 130, 170), (cx + 130, 170), (cx + 170, 980), (cx - 170, 980)], fill=255)
        m.polygon([(cx - 130, 175), (cx - 250, 560), (cx - 195, 580), (cx - 100, 300)], fill=255)
        m.polygon([(cx + 130, 175), (cx + 250, 560), (cx + 195, 580), (cx + 100, 300)], fill=255)
        if category == "SUIT_SET":
            m.rectangle([cx - 120, 980, cx - 20, 1150], fill=255)
            m.rectangle([cx + 20, 980, cx + 120, 1150], fill=255)
        _border(fabric, _shade(base, 0.7), gold, 900, 70)
    # neckline cut
    m.ellipse([cx - 45, 140, cx + 45, 215], fill=0)
    shadow = mask.filter(ImageFilter.GaussianBlur(18))
    canvas = Image.composite(Image.new("RGB", (W, H), (190, 175, 160)), canvas, shadow.point(lambda v: v // 3))
    canvas.paste(fabric, (0, 0), mask)
    # hanger
    d = ImageDraw.Draw(canvas)
    d.arc([cx - 30, 70, cx + 30, 130], 180, 360, fill=(120, 100, 80), width=5)
    d.line([(cx - 140, 165), (cx, 120), (cx + 140, 165)], fill=(120, 100, 80), width=6)
    return _save(canvas)


def _save(img: Image.Image) -> bytes:
    out = io.BytesIO()
    img.save(out, "JPEG", quality=88)
    return out.getvalue()
