"""Customisation pricing and Indian GST calculation.

Product prices are GST-inclusive (the usual way Indian retail shows prices). For each line we
back out the taxable value. Add-ons (fall & pico, blouse stitching, custom fit) are treated as
part of a composite supply whose principal supply is the garment, so they take the garment's rate.

Rate rules (verify with your CA):
* APPAREL_SLAB: 5% when the per-piece value before tax is <= Rs 2,500, otherwise 18%
  (GST rate rationalisation effective 22 Sep 2025).
* FLAT_5 / FLAT_18: fixed rate, e.g. unstitched saree fabric at 5%.
Intra-state supply splits tax equally into CGST + SGST; inter-state supply is IGST.
"""

from dataclasses import dataclass, field

from fastapi import HTTPException

from app.models import BlouseOption, Category, FitType, GstRule, Product

APPAREL_THRESHOLD_PAISE = 250000

MEASUREMENT_FIELDS = (
    "bust",
    "waist",
    "hip",
    "shoulder",
    "sleeve_length",
    "front_neck_depth",
    "back_neck_depth",
    "outfit_length",
)
STANDARD_SIZES = ("XS", "S", "M", "L", "XL", "XXL", "3XL")


def gst_rate_for(product: Product, unit_value_incl_tax: int) -> float:
    if product.gst_rule == GstRule.FLAT_5:
        return 5.0
    if product.gst_rule == GstRule.FLAT_18:
        return 18.0
    # Apparel slab: test the 5% slab using the value before tax.
    value_before_tax_at_5 = unit_value_incl_tax / 1.05
    return 5.0 if value_before_tax_at_5 <= APPAREL_THRESHOLD_PAISE else 18.0


def split_inclusive(amount_incl: int, rate: float) -> tuple[int, int]:
    """Returns (taxable_value, tax) in paise for a GST-inclusive amount."""
    taxable = round(amount_incl * 100 / (100 + rate))
    return taxable, amount_incl - taxable


def validate_measurements(m: dict | None) -> dict:
    if not m:
        raise HTTPException(422, "Custom fit needs measurements")
    clean = {}
    for f in MEASUREMENT_FIELDS:
        v = m.get(f)
        if v is None:
            raise HTTPException(422, f"Measurement '{f}' is required for custom fit")
        try:
            v = float(v)
        except (TypeError, ValueError):
            raise HTTPException(422, f"Measurement '{f}' must be a number (inches)")
        if not 1 <= v <= 80:
            raise HTTPException(422, f"Measurement '{f}' looks out of range (inches)")
        clean[f] = round(v, 2)
    return clean


def normalise_customization(product: Product, raw: dict | None, settings: dict) -> tuple[dict, int]:
    """Validates a cart item's customisation and returns (clean_customization, addon_price_paise)."""
    raw = dict(raw or {})
    addon = 0
    clean: dict = {}
    if product.category == Category.SAREE:
        fall_pico = bool(raw.get("fall_pico", False))
        clean["fall_pico"] = fall_pico
        if fall_pico:
            addon += int(settings["fall_pico_fee"])
        blouse = raw.get("blouse_option") or BlouseOption.NONE
        if blouse not in BlouseOption.__members__:
            raise HTTPException(422, "Unknown blouse option")
        clean["blouse_option"] = blouse
        if blouse == BlouseOption.UNSTITCHED:
            addon += int(settings["blouse_unstitched_fee"])
        elif blouse == BlouseOption.STANDARD_SIZE:
            size = raw.get("blouse_size")
            if size not in STANDARD_SIZES:
                raise HTTPException(422, "Choose a blouse size")
            clean["blouse_size"] = size
            addon += int(settings["blouse_standard_fee"])
        elif blouse == BlouseOption.CUSTOM_FIT:
            clean["measurements"] = validate_measurements(raw.get("measurements"))
            clean["profile_name"] = str(raw.get("profile_name") or "")[:80]
            addon += int(settings["blouse_custom_fee"])
    else:
        fit = raw.get("fit_type") or FitType.STANDARD
        if fit not in FitType.__members__:
            raise HTTPException(422, "Unknown fit type")
        clean["fit_type"] = fit
        if fit == FitType.CUSTOM:
            if not product.supports_custom_fit:
                raise HTTPException(422, "This piece is not available in custom fit")
            clean["measurements"] = validate_measurements(raw.get("measurements"))
            clean["profile_name"] = str(raw.get("profile_name") or "")[:80]
            addon += int(settings["custom_fit_fee"])
    notes = str(raw.get("notes") or "").strip()
    if notes:
        clean["notes"] = notes[:500]
    return clean, addon


def needs_tailoring(customization: dict) -> bool:
    return customization.get("fit_type") == FitType.CUSTOM or customization.get("blouse_option") in (
        BlouseOption.STANDARD_SIZE,
        BlouseOption.CUSTOM_FIT,
    ) or bool(customization.get("fall_pico"))


@dataclass
class PricedLine:
    product: Product
    quantity: int
    unit_price: int
    addon_unit_price: int
    gst_rate: float
    line_total: int
    taxable_value: int
    tax_amount: int


@dataclass
class Totals:
    lines: list[PricedLine] = field(default_factory=list)
    subtotal: int = 0
    shipping_fee: int = 0
    cod_fee: int = 0
    taxable_value: int = 0
    cgst: int = 0
    sgst: int = 0
    igst: int = 0
    total: int = 0
    is_intra_state: bool = True

    def as_dict(self) -> dict:
        return {
            "subtotal": self.subtotal,
            "shipping_fee": self.shipping_fee,
            "cod_fee": self.cod_fee,
            "taxable_value": self.taxable_value,
            "cgst": self.cgst,
            "sgst": self.sgst,
            "igst": self.igst,
            "tax_total": self.cgst + self.sgst + self.igst,
            "total": self.total,
            "is_intra_state": self.is_intra_state,
        }


def price_line(product: Product, quantity: int, addon_unit_price: int) -> PricedLine:
    unit_value = product.price + addon_unit_price
    rate = gst_rate_for(product, unit_value)
    line_total = unit_value * quantity
    taxable, tax = split_inclusive(line_total, rate)
    return PricedLine(product, quantity, product.price, addon_unit_price, rate, line_total, taxable, tax)


def compute_totals(
    lines: list[tuple[Product, int, int]],
    *,
    settings: dict,
    ship_state: str | None,
    business_state: str,
    payment_method: str | None = None,
) -> Totals:
    t = Totals()
    t.is_intra_state = ship_state is None or ship_state.strip().lower() == business_state.strip().lower()
    tax_total = 0
    for product, qty, addon in lines:
        pl = price_line(product, qty, addon)
        t.lines.append(pl)
        t.subtotal += pl.line_total
        t.taxable_value += pl.taxable_value
        tax_total += pl.tax_amount

    if t.subtotal and t.subtotal < int(settings["free_shipping_threshold"]):
        t.shipping_fee = int(settings["shipping_fee"])
    if payment_method == "COD":
        t.cod_fee = int(settings["cod_fee"])
    # Shipping and COD handling are charged GST-inclusive at 18% (SAC 9965/9985).
    for charge in (t.shipping_fee, t.cod_fee):
        if charge:
            taxable, tax = split_inclusive(charge, 18.0)
            t.taxable_value += taxable
            tax_total += tax

    if t.is_intra_state:
        t.cgst = tax_total // 2
        t.sgst = tax_total - t.cgst
    else:
        t.igst = tax_total
    t.total = t.subtotal + t.shipping_fee + t.cod_fee
    return t
