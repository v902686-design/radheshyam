"""AI Catalog Studio: Claude vision garment analysis, garment-preserving prompt synthesis and
side-by-side fidelity verification.

With ANTHROPIC_API_KEY unset, a local Pillow-based analyser/verifier stands in so the workflow can
be demonstrated. Every candidate still requires an admin's visual approval before publishing.
"""

import base64
import io
import logging
from typing import Literal

import anthropic
from PIL import Image, ImageOps
from pydantic import BaseModel, Field

from app.config import get_settings
from app.models import StudioPreset

log = logging.getLogger(__name__)

FALLBACK_BETA = "server-side-fallback-2026-07-01"


# ----------------------------------------------------------------- structured output models
class ColorSwatch(BaseModel):
    name: str = Field(description="Indian textile colour name, e.g. 'rani pink', 'peacock green'")
    hex: str = Field(description="Best-estimate hex colour such as #A0194E")


class GarmentAnalysis(BaseModel):
    category: Literal["SAREE", "LEHENGA", "KURTI", "ANARKALI", "SUIT_SET", "OTHER"]
    fabric_type: str
    weave: str
    embroidery_details: str
    zari_details: str
    border_description: str
    motifs: list[str]
    dominant_colors: list[ColorSwatch]
    neckline: str
    sleeve_style: str
    silhouette: str
    suggested_title: str
    suggested_description: str
    must_preserve: list[str] = Field(
        description="Concrete details a renderer must not change: border widths, motif placement, zari colour"
    )
    photo_quality_notes: str


class FidelityReport(BaseModel):
    color_fidelity: int = Field(ge=0, le=100)
    pattern_fidelity: int = Field(ge=0, le=100)
    embroidery_fidelity: int = Field(ge=0, le=100)
    overall: int = Field(ge=0, le=100)
    issues: list[str]
    recommendation: Literal["APPROVE", "REVIEW", "REJECT"]


ANALYSIS_SYSTEM = (
    "You are a senior catalogue editor for an Indian women's ethnic-wear boutique. You examine raw "
    "garment photos and record exact, verifiable details so that a renderer can produce lookbook "
    "images without altering the garment. Use precise Indian textile vocabulary (Banarasi, Chanderi, "
    "Kanjeevaram, zari, buta, jaal, pallu, gota patti, chikankari, bandhani, kalamkari). When a detail "
    "is not visible, say 'not visible' rather than guessing."
)

VERIFY_SYSTEM = (
    "You are a strict quality reviewer for e-commerce garment imagery. Compare a ORIGINAL garment "
    "photo with a CANDIDATE lookbook render. Score how faithfully the candidate preserves the garment's "
    "colour shades, weave/print pattern, border, zari and embroidery. Lighting and background changes "
    "are acceptable; any change to the garment itself is not. Recommend APPROVE only when a shopper "
    "would receive exactly what the candidate shows."
)

PRESET_DIRECTIONS = {
    StudioPreset.EDITORIAL_MODEL: (
        "Editorial lookbook photograph of a South Asian woman model wearing the exact garment, natural "
        "poised stance, soft directional key light, muted jewel-tone backdrop, full-length framing."
    ),
    StudioPreset.FESTIVE_COURTYARD: (
        "Festive setting in a sunlit heritage courtyard with carved sandstone arches, marigold garlands "
        "and diyas, warm golden-hour light, garment as the clear hero of the frame."
    ),
    StudioPreset.CLEAN_WHITE_STUDIO: (
        "Clean e-commerce studio shot on seamless off-white background, even soft-box lighting, true-to-"
        "life colour, garment neatly draped or on a mannequin, no props."
    ),
}


def _b64(image: bytes) -> str:
    return base64.standard_b64encode(image).decode()


def _client() -> anthropic.AsyncAnthropic:
    return anthropic.AsyncAnthropic(api_key=get_settings().anthropic_api_key)


def _image_block(data: bytes) -> dict:
    return {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": _b64(data)}}


def _for_claude(data: bytes, max_side: int = 1568) -> bytes:
    img = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
    img.thumbnail((max_side, max_side))
    out = io.BytesIO()
    img.save(out, "JPEG", quality=90)
    return out.getvalue()


async def _parse(system: str, content: list[dict], schema: type[BaseModel]) -> BaseModel:
    s = get_settings()
    response = await _client().beta.messages.parse(
        model=s.anthropic_model,
        max_tokens=16000,
        system=system,
        betas=[FALLBACK_BETA],
        fallbacks="default",
        output_config={"effort": "medium"},
        messages=[{"role": "user", "content": content}],
        output_format=schema,
    )
    if response.stop_reason == "refusal":
        raise RuntimeError("Claude declined to analyse this image")
    if response.parsed_output is None:
        raise RuntimeError(f"No structured output (stop_reason={response.stop_reason})")
    return response.parsed_output


# ----------------------------------------------------------------- local fallbacks
_NAMED_COLOURS = {
    "ivory": (245, 240, 225),
    "gold": (212, 175, 55),
    "mustard": (204, 153, 0),
    "marigold": (240, 140, 20),
    "rust": (183, 65, 14),
    "maroon": (128, 0, 32),
    "rani pink": (227, 11, 92),
    "blush pink": (238, 190, 190),
    "red": (200, 30, 40),
    "peacock green": (0, 110, 100),
    "emerald": (20, 120, 70),
    "mint": (170, 220, 190),
    "royal blue": (40, 60, 160),
    "navy": (20, 30, 70),
    "indigo": (60, 40, 120),
    "lavender": (190, 170, 220),
    "purple": (100, 30, 110),
    "black": (20, 20, 20),
    "grey": (128, 128, 128),
    "white": (250, 250, 250),
    "beige": (220, 200, 170),
    "brown": (110, 70, 40),
}


def _nearest_name(rgb: tuple[int, int, int]) -> str:
    return min(_NAMED_COLOURS, key=lambda n: sum((a - b) ** 2 for a, b in zip(_NAMED_COLOURS[n], rgb)))


def dominant_colours(data: bytes, k: int = 5) -> list[tuple[tuple[int, int, int], float]]:
    img = Image.open(io.BytesIO(data)).convert("RGB")
    img.thumbnail((200, 200))
    q = img.quantize(colors=k, method=Image.Quantize.MEDIANCUT)
    palette = q.getpalette() or []
    counts = sorted(q.getcolors() or [], reverse=True)
    total = sum(c for c, _ in counts) or 1
    return [(tuple(palette[i * 3 : i * 3 + 3]), c / total) for c, i in counts]  # type: ignore[misc]


def _mock_analysis(data: bytes, hint_category: str | None) -> GarmentAnalysis:
    colours = dominant_colours(data)
    swatches = [ColorSwatch(name=_nearest_name(rgb), hex="#%02X%02X%02X" % rgb) for rgb, _ in colours[:4]]
    main = swatches[0].name if swatches else "multicolour"
    category = hint_category if hint_category in {"SAREE", "LEHENGA", "KURTI", "ANARKALI", "SUIT_SET"} else "OTHER"
    return GarmentAnalysis(
        category=category,  # type: ignore[arg-type]
        fabric_type="not determined (local preview analyser)",
        weave="not determined",
        embroidery_details="not determined",
        zari_details="not determined",
        border_description="not determined",
        motifs=[],
        dominant_colors=swatches,
        neckline="not visible",
        sleeve_style="not visible",
        silhouette="not determined",
        suggested_title=f"{main.title()} {category.replace('_', ' ').title()}",
        suggested_description=f"A {main} piece. Add fabric and craft details before publishing.",
        must_preserve=[f"exact {s.name} shade ({s.hex})" for s in swatches[:3]],
        photo_quality_notes="Analysed locally from pixel colours. Set ANTHROPIC_API_KEY for full Claude vision analysis.",
    )


def _colour_distance_score(a: bytes, b: bytes) -> int:
    ca, cb = dominant_colours(a), dominant_colours(b, k=8)
    if not ca:
        return 0
    score = 0.0
    for rgb, weight in ca:
        nearest = min(sum((x - y) ** 2 for x, y in zip(rgb, rgb2)) ** 0.5 for rgb2, _ in cb)
        score += weight * max(0.0, 1 - nearest / 120)
    return round(score * 100)


# ----------------------------------------------------------------- public API
async def analyse_garment(image: bytes, hint_category: str | None = None) -> tuple[dict, str, str]:
    """Returns (analysis_dict, source, warning)."""
    if not get_settings().anthropic_enabled:
        return _mock_analysis(image, hint_category).model_dump(), "mock", ""
    try:
        content = [
            _image_block(_for_claude(image)),
            {
                "type": "text",
                "text": (
                    "Analyse this raw boutique garment photo for our catalogue. "
                    + (f"The listing category is {hint_category}. " if hint_category else "")
                    + "Fill every field. List in must_preserve the specific details a lookbook render "
                    "must keep identical (shades, border widths, motif scale and placement, zari tone)."
                ),
            },
        ]
        result = await _parse(ANALYSIS_SYSTEM, content, GarmentAnalysis)
        return result.model_dump(), "claude", ""
    except (anthropic.APIStatusError, anthropic.APIConnectionError, RuntimeError) as exc:
        log.exception("Claude garment analysis failed")
        return _mock_analysis(image, hint_category).model_dump(), "mock", f"Claude analysis unavailable: {exc}"


def build_prompt(analysis: dict, preset: StudioPreset) -> str:
    colours = ", ".join(f"{c['name']} ({c['hex']})" for c in analysis.get("dominant_colors", []))
    preserve = "; ".join(analysis.get("must_preserve", []))
    garment = analysis.get("category", "garment").replace("_", " ").lower()
    parts = [
        PRESET_DIRECTIONS[preset],
        f"Garment: {garment}; fabric {analysis.get('fabric_type', '')}; weave {analysis.get('weave', '')}.",
        f"Embroidery: {analysis.get('embroidery_details', '')}. Zari: {analysis.get('zari_details', '')}.",
        f"Border: {analysis.get('border_description', '')}. Motifs: {', '.join(analysis.get('motifs', []))}.",
        f"Neckline: {analysis.get('neckline', '')}; sleeves: {analysis.get('sleeve_style', '')}; "
        f"silhouette: {analysis.get('silhouette', '')}.",
        f"Exact colours to reproduce: {colours}.",
        f"Must remain identical to the reference photo: {preserve}.",
        "Do not recolour, restyle, simplify or add embellishments. Photorealistic, no text or watermark.",
    ]
    return " ".join(p for p in parts if p.strip())


async def verify_candidate(original: bytes, candidate: bytes, analysis: dict) -> dict:
    if not get_settings().anthropic_enabled:
        colour = _colour_distance_score(original, candidate)
        return {
            "color_fidelity": colour,
            "pattern_fidelity": 100,
            "embroidery_fidelity": 100,
            "overall": colour,
            "issues": [
                "Local check compares colour palettes only. The mock renderer reuses the original pixels, "
                "so pattern and embroidery are unchanged by construction."
            ],
            "recommendation": "REVIEW",
            "source": "mock",
        }
    try:
        content = [
            {"type": "text", "text": "ORIGINAL garment photo:"},
            _image_block(_for_claude(original)),
            {"type": "text", "text": "CANDIDATE lookbook render:"},
            _image_block(_for_claude(candidate)),
            {
                "type": "text",
                "text": "Details that must be preserved: "
                + "; ".join(analysis.get("must_preserve", []))
                + ". Score the candidate and list every visible deviation in the garment itself.",
            },
        ]
        report = await _parse(VERIFY_SYSTEM, content, FidelityReport)
        data = report.model_dump()
        data["source"] = "claude"
        return data
    except (anthropic.APIStatusError, anthropic.APIConnectionError, RuntimeError) as exc:
        log.exception("Claude fidelity verification failed")
        return {
            "color_fidelity": 0,
            "pattern_fidelity": 0,
            "embroidery_fidelity": 0,
            "overall": 0,
            "issues": [f"Automatic verification unavailable: {exc}. Review manually."],
            "recommendation": "REVIEW",
            "source": "error",
        }
