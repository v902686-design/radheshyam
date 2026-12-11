"""WhatsApp Business Cloud API notifications.

Business-initiated WhatsApp messages must use pre-approved templates. Create these templates in
Meta Business Manager with the same names and body parameters before going live:

* order_placed            {{1}} name, {{2}} order number, {{3}} amount
* order_status_update     {{1}} name, {{2}} order number, {{3}} stage, {{4}} note
* order_dispatched        {{1}} name, {{2}} order number, {{3}} courier, {{4}} tracking link
* consultation_booked     {{1}} name, {{2}} date, {{3}} time, {{4}} language
* otp_code (authentication category) {{1}} code

Without credentials every message is recorded in notification_logs with status MOCKED, which the
admin portal shows so the flows can be tested.
"""

import logging

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models import NotificationLog

log = logging.getLogger(__name__)


async def send_whatsapp_template(
    db: AsyncSession,
    to_phone: str,
    template: str,
    params: list[str],
    *,
    order_id: str | None = None,
    button_param: str | None = None,
    redact_params: bool = False,
) -> bool:
    s = get_settings()
    recipient = to_phone.lstrip("+")
    entry = NotificationLog(
        channel="WHATSAPP",
        recipient=recipient,
        template=template,
        payload={"params": ["******"] * len(params) if redact_params else params},
        status="MOCKED",
        order_id=order_id,
    )
    db.add(entry)
    if not s.whatsapp_enabled:
        log.info("[whatsapp:mock] %s -> %s %s", template, recipient, entry.payload["params"])
        return False

    components: list[dict] = [
        {"type": "body", "parameters": [{"type": "text", "text": str(p)} for p in params]}
    ]
    if button_param is not None:
        components.append(
            {
                "type": "button",
                "sub_type": "url",
                "index": "0",
                "parameters": [{"type": "text", "text": button_param}],
            }
        )
    body = {
        "messaging_product": "whatsapp",
        "to": recipient,
        "type": "template",
        "template": {
            "name": template,
            "language": {"code": s.whatsapp_template_language},
            "components": components,
        },
    }
    url = f"https://graph.facebook.com/{s.whatsapp_api_version}/{s.whatsapp_phone_number_id}/messages"
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.post(url, json=body, headers={"Authorization": f"Bearer {s.whatsapp_token}"})
        if resp.status_code >= 400:
            entry.status = "FAILED"
            entry.error = resp.text[:1000]
            log.error("WhatsApp send failed: %s", resp.text)
            return False
        entry.status = "SENT"
        return True
    except httpx.HTTPError as exc:
        entry.status = "FAILED"
        entry.error = str(exc)[:1000]
        log.exception("WhatsApp send error")
        return False


async def send_otp_message(db: AsyncSession, phone: str, code: str) -> bool:
    # Authentication templates repeat the code as the copy-code button parameter.
    delivered = await send_whatsapp_template(
        db, phone, "otp_code", [code], button_param=code, redact_params=True
    )
    await db.commit()
    return delivered
