"""Seeds an admin, a master tailor, a demo customer, store settings and a sample Indian boutique
catalogue with illustrated placeholder images.

Usage:  alembic upgrade head && python -m app.seed   (idempotent: skips products whose SKU exists)
        python -m app.seed --reset    (drops every table and re-runs migrations first; local dev only)
"""

import asyncio
import sys

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import select, text

from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.models import (
    CodRiskPincode,
    DispatchType,
    GstRule,
    ImageKind,
    MeasurementProfile,
    Product,
    ProductImage,
    ProductVariant,
    Role,
    User,
)
from app.security import hash_password
from app.seed_images import render
from app.services.storage import get_storage

SIZES = ["XS", "S", "M", "L", "XL", "XXL", "3XL"]
WASH_SILK = "Dry clean only. Store folded in a muslin cloth; refold every few months to protect the zari."
WASH_COTTON = "Gentle hand wash in cold water with mild detergent. Dry in shade. Warm iron on reverse."
WASH_GEORGETTE = "Dry clean recommended. Steam iron on low. Keep away from sharp jewellery."
ALTER_2IN = "Inner seams carry a 2-inch alteration margin at bust, waist and hip."
ALTER_BLOUSE = "Blouse piece: 0.8 m, enough for a sleeved blouse up to 44-inch bust."

# (sku, name, category, fabric, craft, occasion, color, color_hex, accent_hex, motif, price_rs, mrp_rs,
#  dispatch, days, one_of_one, collection, gst_rule, hsn, flags, description)
PRODUCTS = [
    ("SR-BAN-001", "Rani Pink Banarasi Katan Silk Saree", "SAREE", "Banarasi", "Zari", "Bridal", "Pink", "#C2185B", "#E8C15A", "buta",
     24500, 28900, "READY_TO_SHIP", 2, True, "Bridal", "FLAT_5", "5007", {"featured", "new"},
     "Handwoven on a pit loom in Varanasi, this katan silk saree carries gold zari butis across the body and a heavy kadhua pallu. Comes with an unstitched blouse piece."),
    ("SR-KAN-002", "Temple Border Kanjeevaram Silk Saree", "SAREE", "Silk", "Zari", "Wedding", "Maroon", "#7B1E2B", "#D4AF37", "jaal",
     32000, None, "READY_TO_SHIP", 3, True, "Bridal", "FLAT_5", "5007", {"featured"},
     "Pure mulberry silk with a contrast korvai temple border and a rich zari jaal pallu. A one-of-a-kind heirloom weave."),
    ("SR-CHN-003", "Mint Chanderi Silk-Cotton Saree", "SAREE", "Chanderi", "Zari", "Festive", "Green", "#8FCFB0", "#C9A227", "buta",
     6800, 7900, "READY_TO_SHIP", 2, False, "Festive", "FLAT_5", "5007", {"new"},
     "Featherlight Chanderi with sheer texture, tiny zari butis and a slim gold border. Perfect for day functions."),
    ("SR-KAL-004", "Indigo Kalamkari Mulmul Saree", "SAREE", "Mulmul", "Kalamkari", "Everyday", "Blue", "#2B3A67", "#E0B87A", "kalamkari",
     3200, None, "READY_TO_SHIP", 2, False, "Handloom", "FLAT_5", "5208", {"new"},
     "Hand-painted kalamkari motifs on breathable mulmul cotton, dyed with natural colours in Pedana."),
    ("SR-BAN-005", "Mustard Bandhani Georgette Saree", "SAREE", "Georgette", "Bandhani", "Festive", "Yellow", "#D9A419", "#8B1E3F", "bandhani",
     5400, 6200, "READY_TO_SHIP", 2, False, "Festive", "FLAT_5", "5407", set(),
     "Hand-tied bandhani dots from Jamnagar on fluid georgette with a gota lace border."),
    ("LH-BRD-006", "Crimson Zardozi Bridal Lehenga Set", "LEHENGA", "Silk", "Zari", "Bridal", "Red", "#B71C1C", "#E3C16F", "jaal",
     89000, 99000, "MADE_TO_ORDER", 21, False, "Bridal", "APPAREL_SLAB", "6204", {"featured"},
     "Raw silk lehenga with hand zardozi and dabka jaal, a matching blouse and a net dupatta with scalloped borders. Made to your measurements."),
    ("LH-FST-007", "Peacock Green Georgette Lehenga", "LEHENGA", "Georgette", "Zari", "Festive", "Green", "#00695C", "#E8C15A", "buta",
     18500, None, "MADE_TO_ORDER", 14, False, "Festive", "APPAREL_SLAB", "6204", {"new"},
     "Flowing georgette kalis with sequin and zari butis, paired with a contrast blouse and organza dupatta."),
    ("LH-CHN-008", "Ivory Chikankari Lehenga", "LEHENGA", "Georgette", "Chikankari", "Wedding", "White", "#F3EBDD", "#B8A27A", "chikan",
     27500, 31000, "MADE_TO_ORDER", 18, False, "Bridal", "APPAREL_SLAB", "6204", set(),
     "Lucknowi chikankari shadow work with mukaish highlights on soft georgette. Day-wedding favourite."),
    ("KT-CHK-009", "White Chikankari Mulmul Kurti", "KURTI", "Mulmul", "Chikankari", "Everyday", "White", "#F7F4EE", "#C7BBA6", "chikan",
     1850, 2200, "READY_TO_SHIP", 1, False, "Handloom", "APPAREL_SLAB", "6211", {"new"},
     "Hand-embroidered chikankari on breathable mulmul. Straight cut, three-quarter sleeves."),
    ("KT-KAL-010", "Rust Kalamkari Cotton Kurti", "KURTI", "Mulmul", "Kalamkari", "Everyday", "Orange", "#B5542C", "#2B3A67", "kalamkari",
     1450, None, "READY_TO_SHIP", 1, False, "Handloom", "APPAREL_SLAB", "6211", set(),
     "A-line kurti in hand-block kalamkari with side pockets."),
    ("KT-BAN-011", "Bandhani Silk Kurti", "KURTI", "Silk", "Bandhani", "Festive", "Purple", "#5E2A84", "#F2C94C", "bandhani",
     3400, 3900, "READY_TO_SHIP", 2, False, "Festive", "APPAREL_SLAB", "6211", {"featured"},
     "Modal silk bandhani kurti with gota detailing at the neckline."),
    ("AN-CHN-012", "Blush Chanderi Anarkali", "ANARKALI", "Chanderi", "Zari", "Festive", "Pink", "#E8B4B8", "#C9A227", "buta",
     7900, 8900, "MADE_TO_ORDER", 10, False, "Festive", "APPAREL_SLAB", "6204", {"new", "featured"},
     "Floor-length Chanderi anarkali with 24 kalis and zari buti, with churidar and dupatta."),
    ("AN-GEO-013", "Midnight Navy Georgette Anarkali", "ANARKALI", "Georgette", "Zari", "Wedding", "Blue", "#1B2A4A", "#D4AF37", "jaal",
     12500, None, "MADE_TO_ORDER", 12, False, "Bridal", "APPAREL_SLAB", "6204", set(),
     "Georgette anarkali with a zari jaal yoke and sheer sleeves."),
    ("SS-CHN-014", "Lavender Chanderi Suit Set", "SUIT_SET", "Chanderi", "Chikankari", "Festive", "Purple", "#B9A3D6", "#F7F4EE", "chikan",
     4600, 5200, "READY_TO_SHIP", 2, False, "Festive", "APPAREL_SLAB", "6204", {"new"},
     "Three-piece Chanderi suit: chikankari kurta, cotton pants and a sheer dupatta."),
    ("SS-MUL-015", "Haldi Yellow Mulmul Suit Set", "SUIT_SET", "Mulmul", "Bandhani", "Everyday", "Yellow", "#F2C94C", "#B5542C", "bandhani",
     2400, None, "READY_TO_SHIP", 1, False, "Handloom", "APPAREL_SLAB", "6204", set(),
     "Breezy mulmul kurta with bandhani dupatta and straight pants."),
    ("SS-SLK-016", "Emerald Silk Zari Suit Set", "SUIT_SET", "Silk", "Zari", "Wedding", "Green", "#1E6B4E", "#E3C16F", "jaal",
     9800, 11500, "MADE_TO_ORDER", 10, False, "Bridal", "APPAREL_SLAB", "6204", {"featured"},
     "Silk kurta with a zari jaal yoke, tissue dupatta and silk palazzos. Stitched to your size."),
]


def _wash(fabric: str) -> str:
    return {"Silk": WASH_SILK, "Banarasi": WASH_SILK, "Chanderi": WASH_SILK, "Georgette": WASH_GEORGETTE}.get(fabric, WASH_COTTON)


def _migrate() -> None:
    cfg = Config(str(Path(__file__).resolve().parent.parent / "alembic.ini"))
    command.upgrade(cfg, "head")


async def seed(reset: bool = False) -> None:
    s = get_settings()
    if reset:
        if s.is_production:
            raise SystemExit("--reset is disabled in production")
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.drop_all)
            await conn.execute(text("DROP TABLE IF EXISTS alembic_version"))
    await asyncio.to_thread(_migrate)
    storage = get_storage()
    async with SessionLocal() as db:
        async def ensure_user(email, password, name, role, phone=None):
            user = (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()
            if user is None:
                user = User(email=email, name=name, role=role, phone=phone, password_hash=hash_password(password))
                db.add(user)
                await db.flush()
            return user

        await ensure_user(s.seed_admin_email, s.seed_admin_password, "Boutique Owner", Role.ADMIN)
        await ensure_user(s.seed_tailor_email, s.seed_tailor_password, "Master Tailor", Role.TAILOR)
        demo = await ensure_user("customer@boutique.local", "Customer!2026", "Ananya Rao", Role.CUSTOMER, "+919876543210")
        has_profile = (
            await db.execute(select(MeasurementProfile).where(MeasurementProfile.user_id == demo.id))
        ).first()
        if not has_profile:
            db.add(
                MeasurementProfile(
                    user_id=demo.id, name="Me", bust=36, waist=30, hip=39, shoulder=14.5, sleeve_length=17,
                    front_neck_depth=7, back_neck_depth=8, outfit_length=44, notes="Prefers a relaxed fit",
                )
            )
        for pin, reason in (("110093", "High RTO area (sample)"), ("800001", "Repeated COD refusals (sample)")):
            if await db.get(CodRiskPincode, pin) is None:
                db.add(CodRiskPincode(pincode=pin, reason=reason))

        created = 0
        for idx, row in enumerate(PRODUCTS):
            (sku, name, cat, fabric, craft, occasion, color, color_hex, accent, motif, price, mrp,
             dispatch, days, one_of_one, collection, gst_rule, hsn, flags, desc) = row
            if (await db.execute(select(Product.id).where(Product.sku == sku))).scalar_one_or_none():
                continue
            slug = name.lower().replace(" ", "-").replace("'", "")
            p = Product(
                sku=sku, slug=slug, name=name, description=desc, category=cat, fabric=fabric, craft=craft,
                occasion=occasion, color=color, color_hex=color_hex, price=price * 100,
                compare_at_price=mrp * 100 if mrp else None, dispatch_type=DispatchType(dispatch),
                dispatch_days=days, is_one_of_one=one_of_one, wash_care=_wash(fabric),
                fabric_notes=f"{fabric} with {craft.lower()} work. Colour: {color.lower()} ({color_hex}).",
                alteration_notes=ALTER_BLOUSE if cat == "SAREE" else ALTER_2IN,
                gst_rule=GstRule(gst_rule), hsn_code=hsn, weight_grams=900 if cat in ("SAREE", "LEHENGA") else 500,
                supports_custom_fit=cat != "SAREE", is_featured="featured" in flags, is_new_arrival="new" in flags,
                collection=collection,
            )
            if cat == "SAREE":
                p.variants = [ProductVariant(size="FREE", stock=1 if one_of_one else 6, sort_order=0)]
            else:
                p.variants = [
                    ProductVariant(size=sz, stock=(0 if sz == "3XL" and idx % 3 == 0 else 4 - abs(i - 3) // 2), sort_order=i)
                    for i, sz in enumerate(SIZES)
                ]
            images = []
            for j, variant in enumerate(("lookbook", "detail")):
                data = render(cat, color_hex, accent, motif, seed=idx * 10 + j, variant=variant)
                url = storage.save(data, f"products/{sku.lower()}", "jpg")
                images.append(
                    ProductImage(
                        url=url,
                        kind=ImageKind.LOOKBOOK if variant == "lookbook" else ImageKind.DETAIL,
                        alt=f"{name} {'lookbook' if variant == 'lookbook' else 'fabric close-up'}",
                        sort_order=j,
                    )
                )
            p.images = images
            db.add(p)
            created += 1
        await db.commit()
    print(f"Seed complete: {created} products added.")
    print(f"Admin: {s.seed_admin_email} / {s.seed_admin_password}")
    print(f"Tailor: {s.seed_tailor_email} / {s.seed_tailor_password}")
    print("Demo customer: customer@boutique.local / Customer!2026")


if __name__ == "__main__":
    asyncio.run(seed(reset="--reset" in sys.argv))
