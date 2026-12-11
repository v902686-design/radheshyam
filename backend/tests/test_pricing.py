from app.models import Category, GstRule, Product
from app.services import pricing

SETTINGS = {
    "fall_pico_fee": 15000,
    "blouse_unstitched_fee": 0,
    "blouse_standard_fee": 80000,
    "blouse_custom_fee": 120000,
    "custom_fit_fee": 50000,
    "shipping_fee": 9900,
    "free_shipping_threshold": 199900,
    "cod_fee": 0,
}


def product(price_rs: int, rule=GstRule.APPAREL_SLAB, category=Category.KURTI) -> Product:
    return Product(price=price_rs * 100, gst_rule=rule, category=category, supports_custom_fit=True)


def test_apparel_slab_threshold():
    assert pricing.gst_rate_for(product(2000), 200000) == 5.0
    assert pricing.gst_rate_for(product(2625), 262500) == 5.0  # 2625 / 1.05 = 2500
    assert pricing.gst_rate_for(product(2700), 270000) == 18.0
    assert pricing.gst_rate_for(product(90000, GstRule.FLAT_5, Category.SAREE), 9000000) == 5.0


def test_inclusive_split():
    taxable, tax = pricing.split_inclusive(105000, 5.0)
    assert (taxable, tax) == (100000, 5000)


def test_intra_vs_inter_state():
    p = product(1850)
    intra = pricing.compute_totals([(p, 1, 0)], settings=SETTINGS, ship_state="Telangana", business_state="Telangana")
    inter = pricing.compute_totals([(p, 1, 0)], settings=SETTINGS, ship_state="Karnataka", business_state="Telangana")
    assert intra.cgst > 0 and intra.sgst > 0 and intra.igst == 0
    assert inter.igst == intra.cgst + intra.sgst and inter.cgst == 0
    assert intra.shipping_fee == 9900  # below free-shipping threshold
    assert intra.total == 185000 + 9900


def test_saree_addons():
    saree = product(6800, GstRule.FLAT_5, Category.SAREE)
    clean, addon = pricing.normalise_customization(
        saree, {"fall_pico": True, "blouse_option": "STANDARD_SIZE", "blouse_size": "M"}, SETTINGS
    )
    assert addon == 15000 + 80000
    assert clean["blouse_size"] == "M"


def test_custom_fit_requires_measurements():
    import pytest
    from fastapi import HTTPException

    with pytest.raises(HTTPException):
        pricing.normalise_customization(product(1850), {"fit_type": "CUSTOM"}, SETTINGS)
