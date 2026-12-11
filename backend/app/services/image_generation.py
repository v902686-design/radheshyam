"""Pluggable image-to-image rendering for the AI Catalog Studio.

Claude analyses garments and writes garment-preserving prompts, but it does not output pixels, so
lookbook rendering goes through an ImageGenerationProvider. To add a real service, subclass
ImageGenerationProvider, implement generate(), and register it in PROVIDERS; then set
IMAGE_GENERATION_PROVIDER to its name.

MockStudioProvider composes the real garment photo onto preset backdrops with Pillow. It never
alters the garment's pixels, so it is a safe local preview of the approval workflow.
"""

import io
import random
from abc import ABC, abstractmethod

from PIL import Image, ImageDraw, ImageFilter, ImageOps

from app.config import get_settings
from app.models import StudioPreset

PRESET_LABELS = {
    StudioPreset.EDITORIAL_MODEL: "Editorial South Asian Model",
    StudioPreset.FESTIVE_COURTYARD: "Festive Courtyard",
    StudioPreset.CLEAN_WHITE_STUDIO: "Clean White Studio",
}


class ImageGenerationProvider(ABC):
    name: str = "base"

    @abstractmethod
    async def generate(self, raw_image: bytes, prompt: str, preset: StudioPreset, count: int) -> list[bytes]:
        """Returns `count` rendered JPEG images that preserve the garment in raw_image."""


def _gradient(size: tuple[int, int], top: tuple[int, int, int], bottom: tuple[int, int, int]) -> Image.Image:
    w, h = size
    base = Image.new("RGB", size, top)
    draw = ImageDraw.Draw(base)
    for y in range(h):
        t = y / max(1, h - 1)
        color = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        draw.line([(0, y), (w, y)], fill=color)
    return base


def _backdrop(preset: StudioPreset, size: tuple[int, int], rng: random.Random) -> Image.Image:
    w, h = size
    if preset == StudioPreset.CLEAN_WHITE_STUDIO:
        bg = _gradient(size, (252, 251, 249), (236, 233, 228))
        draw = ImageDraw.Draw(bg)
        draw.ellipse([w * 0.15, h * 0.86, w * 0.85, h * 0.97], fill=(224, 220, 214))
        return bg.filter(ImageFilter.GaussianBlur(6))
    if preset == StudioPreset.FESTIVE_COURTYARD:
        bg = _gradient(size, (244, 196, 120), (176, 74, 44))
        draw = ImageDraw.Draw(bg)
        # Courtyard arch and floor
        draw.rectangle([0, h * 0.78, w, h], fill=(150, 62, 40))
        aw = w * 0.72
        x0, x1 = (w - aw) / 2, (w + aw) / 2
        draw.rectangle([x0, h * 0.22, x1, h * 0.78], fill=(255, 226, 170))
        draw.pieslice([x0, h * 0.06, x1, h * 0.38], 180, 360, fill=(255, 226, 170))
        # Marigold garland dots
        for i in range(28):
            cx = w * (i + 0.5) / 28
            cy = h * 0.04 + 18 * abs(((i % 7) - 3)) / 3
            r = rng.randint(9, 13)
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 160 + rng.randint(-20, 20), 20))
        return bg.filter(ImageFilter.GaussianBlur(3))
    # Editorial: deep jewel tones with a soft spotlight
    palettes = [((60, 18, 38), (128, 30, 63)), ((16, 48, 52), (26, 92, 96)), ((40, 24, 70), (92, 52, 130))]
    top, bottom = palettes[rng.randrange(len(palettes))]
    bg = _gradient(size, top, bottom)
    glow = Image.new("L", size, 0)
    ImageDraw.Draw(glow).ellipse([w * 0.12, h * 0.08, w * 0.88, h * 0.9], fill=110)
    glow = glow.filter(ImageFilter.GaussianBlur(120))
    return Image.composite(Image.new("RGB", size, (255, 236, 214)), bg, glow)


def _compose(raw: Image.Image, preset: StudioPreset, variant: int) -> bytes:
    rng = random.Random(variant * 7919 + sum(map(ord, preset.value)))
    canvas_size = (1200, 1600)
    bg = _backdrop(preset, canvas_size, rng)
    scale = [0.78, 0.7, 0.84][variant % 3]
    garment = ImageOps.contain(raw, (int(canvas_size[0] * scale), int(canvas_size[1] * scale)))
    # Rounded mask so the photo sits like a styled print; garment pixels are untouched.
    mask = Image.new("L", garment.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, *garment.size], radius=28, fill=255)
    x = (canvas_size[0] - garment.width) // 2 + [0, -30, 30][variant % 3]
    y = int(canvas_size[1] * 0.08) + [0, 40, -10][variant % 3]
    shadow = Image.new("L", canvas_size, 0)
    ImageDraw.Draw(shadow).rounded_rectangle(
        [x + 18, y + 26, x + garment.width + 18, y + garment.height + 26], radius=32, fill=120
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(24))
    bg = Image.composite(Image.new("RGB", canvas_size, (20, 12, 10)), bg, shadow)
    bg.paste(garment, (x, y), mask)
    out = io.BytesIO()
    bg.save(out, "JPEG", quality=90)
    return out.getvalue()


class MockStudioProvider(ImageGenerationProvider):
    name = "mock-studio"

    async def generate(self, raw_image: bytes, prompt: str, preset: StudioPreset, count: int) -> list[bytes]:
        raw = ImageOps.exif_transpose(Image.open(io.BytesIO(raw_image))).convert("RGB")
        return [_compose(raw, preset, i) for i in range(count)]


PROVIDERS: dict[str, type[ImageGenerationProvider]] = {"mock": MockStudioProvider}


def get_provider() -> ImageGenerationProvider:
    name = get_settings().image_generation_provider
    cls = PROVIDERS.get(name)
    if cls is None:
        raise RuntimeError(f"Unknown IMAGE_GENERATION_PROVIDER '{name}'. Known: {', '.join(PROVIDERS)}")
    return cls()
