"""PDF generation with ReportLab: GST tax invoices and tailor job sheets.

Job sheets deliberately omit customer contact details, address and all monetary amounts.
"""

import io
from datetime import timezone
from zoneinfo import ZoneInfo

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Image as RLImage
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.config import get_settings
from app.models import Order
from app.services.pricing import MEASUREMENT_FIELDS
from app.services.storage import get_storage

IST = ZoneInfo("Asia/Kolkata")
MAROON = colors.HexColor("#7A1F2B")
GOLD = colors.HexColor("#C9A227")
_styles = getSampleStyleSheet()
H1 = ParagraphStyle("h1", parent=_styles["Heading1"], textColor=MAROON, fontSize=18, spaceAfter=4)
H2 = ParagraphStyle("h2", parent=_styles["Heading2"], textColor=MAROON, fontSize=12, spaceBefore=8, spaceAfter=4)
BODY = ParagraphStyle("body", parent=_styles["BodyText"], fontSize=9, leading=12)
SMALL = ParagraphStyle("small", parent=BODY, fontSize=8, textColor=colors.HexColor("#555555"))


def rupees(paise: int) -> str:
    # "Rs." avoids depending on a font that has the rupee glyph.
    value = paise / 100
    whole, frac = f"{value:.2f}".split(".")
    # Indian digit grouping
    if len(whole) > 3:
        head, tail = whole[:-3], whole[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        whole = ",".join(groups + [tail])
    return f"Rs. {whole}.{frac}"


def _grid(data, widths, header=True):
    t = Table(data, colWidths=widths, repeatRows=1 if header else 0)
    style = [
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#D8CFC4")),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]
    if header:
        style += [
            ("BACKGROUND", (0, 0), (-1, 0), MAROON),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ]
    t.setStyle(TableStyle(style))
    return t


def _customisation_lines(c: dict) -> list[str]:
    lines = []
    if c.get("fall_pico"):
        lines.append("Fall & Pico finishing")
    blouse = c.get("blouse_option")
    if blouse and blouse != "NONE":
        label = blouse.replace("_", " ").title()
        if blouse == "STANDARD_SIZE":
            label += f" ({c.get('blouse_size')})"
        lines.append(f"Blouse: {label}")
    if c.get("fit_type") == "CUSTOM":
        lines.append("Custom fit")
    if c.get("profile_name"):
        lines.append(f"Profile: {c['profile_name']}")
    if c.get("notes"):
        lines.append(f"Notes: {c['notes']}")
    return lines


def render_invoice(order: Order) -> bytes:
    s = get_settings()
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=15 * mm, rightMargin=15 * mm, topMargin=14 * mm)
    created = order.created_at.replace(tzinfo=order.created_at.tzinfo or timezone.utc).astimezone(IST)
    story = [
        Paragraph("TAX INVOICE", H1),
        Paragraph(
            f"<b>{s.business_legal_name}</b><br/>{s.business_address}<br/>GSTIN: {s.business_gstin} "
            f"&nbsp;|&nbsp; State: {s.business_state}",
            BODY,
        ),
        Spacer(1, 6),
        _grid(
            [
                [
                    Paragraph(
                        f"<b>Invoice No:</b> {order.invoice_number}<br/><b>Order No:</b> {order.order_number}"
                        f"<br/><b>Date:</b> {created:%d %b %Y}<br/><b>Payment:</b> "
                        f"{'Prepaid' if order.payment_method == 'PREPAID' else 'Cash on Delivery'}",
                        BODY,
                    ),
                    Paragraph(
                        f"<b>Bill / Ship to:</b><br/>{order.customer_name}<br/>{order.ship_line1} {order.ship_line2}"
                        f"<br/>{order.ship_city}, {order.ship_state} {order.ship_pincode}<br/>"
                        f"Place of supply: {order.ship_state}",
                        BODY,
                    ),
                ]
            ],
            [90 * mm, 90 * mm],
            header=False,
        ),
        Spacer(1, 8),
    ]
    rows = [["#", "Item", "HSN", "Qty", "Rate (incl.)", "GST %", "Taxable", "Tax", "Amount"]]
    for i, it in enumerate(order.items, start=1):
        desc = f"<b>{it.product_name}</b><br/>SKU {it.sku} · Size {it.size}"
        extras = _customisation_lines(it.customization or {})
        if extras:
            desc += "<br/>" + "<br/>".join(extras)
        rows.append(
            [
                str(i),
                Paragraph(desc, BODY),
                it.hsn_code,
                str(it.quantity),
                rupees(it.unit_price + it.addon_unit_price),
                f"{it.gst_rate:g}",
                rupees(it.taxable_value),
                rupees(it.tax_amount),
                rupees(it.line_total),
            ]
        )
    for label, amount in (("Shipping (SAC 9965, 18%)", order.shipping_fee), ("COD handling (18%)", order.cod_fee)):
        if amount:
            taxable = round(amount * 100 / 118)
            rows.append(["", label, "", "", "", "18", rupees(taxable), rupees(amount - taxable), rupees(amount)])
    story.append(_grid(rows, [7 * mm, 55 * mm, 13 * mm, 9 * mm, 21 * mm, 11 * mm, 21 * mm, 19 * mm, 22 * mm]))
    story.append(Spacer(1, 8))
    tax_rows = [["Taxable value", rupees(order.taxable_value)]]
    if order.is_intra_state:
        tax_rows += [["CGST", rupees(order.cgst)], ["SGST", rupees(order.sgst)]]
    else:
        tax_rows += [["IGST", rupees(order.igst)]]
    tax_rows += [["Grand total (incl. GST)", rupees(order.total)]]
    summary = _grid(tax_rows, [60 * mm, 40 * mm], header=False)
    summary.hAlign = "RIGHT"
    story.append(summary)
    story.append(Spacer(1, 12))
    story.append(
        Paragraph(
            "Prices are inclusive of GST. Customised and made-to-measure pieces are non-returnable except for "
            "manufacturing defects; see our return policy. This is a computer-generated invoice.",
            SMALL,
        )
    )
    doc.build(story)
    return buf.getvalue()


def _image_flowable(url: str, max_w: float, max_h: float):
    if not url:
        return Paragraph("No reference image", SMALL)
    path = get_storage().local_path(url)
    if path is None:
        return Paragraph("Reference image unavailable", SMALL)
    img = RLImage(str(path))
    ratio = min(max_w / img.imageWidth, max_h / img.imageHeight)
    img.drawWidth, img.drawHeight = img.imageWidth * ratio, img.imageHeight * ratio
    return img


def render_job_sheet(order: Order, fabric_notes: dict[str, str]) -> bytes:
    """One page per tailoring line. No contact details, address, payment or price."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=15 * mm, rightMargin=15 * mm, topMargin=14 * mm)
    story = []
    created = order.created_at.replace(tzinfo=order.created_at.tzinfo or timezone.utc).astimezone(IST)
    for idx, it in enumerate(order.items, start=1):
        c = it.customization or {}
        story += [
            Paragraph(f"TAILOR JOB SHEET · {order.order_number}-{idx}", H1),
            Paragraph(
                f"Ordered {created:%d %b %Y}"
                + (f" · Dispatch by {order.expected_dispatch_date:%d %b %Y}" if order.expected_dispatch_date else "")
                + f" · Customer ref: {order.customer_name.split(' ')[0]}",
                SMALL,
            ),
            Spacer(1, 6),
        ]
        details = [
            ["Garment", f"{it.product_name} (SKU {it.sku})"],
            ["Size", it.size],
            ["Quantity", str(it.quantity)],
        ]
        for line in _customisation_lines(c):
            k, _, v = line.partition(":")
            details.append([k.strip() if v else "Work", v.strip() or line])
        notes = fabric_notes.get(it.product_id or "", "")
        if notes:
            details.append(["Fabric notes", Paragraph(notes, BODY)])
        left = _grid(details, [28 * mm, 72 * mm], header=False)
        right = _image_flowable(it.image_url, 75 * mm, 95 * mm)
        story.append(Table([[left, right]], colWidths=[102 * mm, 78 * mm], style=[("VALIGN", (0, 0), (-1, -1), "TOP")]))
        story.append(Paragraph("Measurements (inches)", H2))
        m = c.get("measurements")
        if m:
            rows = [["Measurement", "Inches"]] + [[f.replace("_", " ").title(), f"{m.get(f, '')}"] for f in MEASUREMENT_FIELDS]
            story.append(_grid(rows, [60 * mm, 30 * mm]))
        elif c.get("blouse_size"):
            story.append(Paragraph(f"Standard blouse size {c['blouse_size']} (use house size chart).", BODY))
        else:
            story.append(Paragraph(f"Standard size {it.size} (use house size chart).", BODY))
        story.append(Spacer(1, 10))
        sign = _grid(
            [["Cut by", "Stitched by", "QC by", "Date"], ["", "", "", ""]], [45 * mm, 45 * mm, 45 * mm, 45 * mm]
        )
        story.append(sign)
        if idx < len(order.items):
            from reportlab.platypus import PageBreak

            story.append(PageBreak())
    doc.build(story)
    return buf.getvalue()
