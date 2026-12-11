"""Single-piece reservation locks.

A variant is "lockable" when it belongs to a one-of-one product or only one unit is left.
Adding it to a cart takes a 10-minute lock owned by that cart; a second shopper gets a
409 until the lock lapses or the first cart removes the item or checks out.
"""

from fastapi import HTTPException

from app.config import get_settings
from app.kv import get_kv
from app.models import Product, ProductVariant


def _key(variant_id: str) -> str:
    return f"lock:variant:{variant_id}"


def is_lockable(product: Product, variant: ProductVariant) -> bool:
    return product.is_one_of_one or variant.stock <= 1


async def acquire(variant_id: str, cart_id: str) -> int:
    """Takes or refreshes the lock for cart_id. Returns seconds remaining."""
    kv = get_kv()
    ttl = get_settings().reservation_minutes * 60
    key = _key(variant_id)
    if await kv.set_nx(key, cart_id, ttl):
        return ttl
    holder = await kv.get(key)
    if holder == cart_id:
        await kv.expire(key, ttl)
        return ttl
    if holder is None:  # expired between calls
        if await kv.set_nx(key, cart_id, ttl):
            return ttl
    raise HTTPException(
        409,
        "Someone else is checking out this one-of-a-kind piece right now. "
        "It will be released within 10 minutes if they don't complete payment.",
    )


async def holder_ttl(variant_id: str, cart_id: str) -> int | None:
    kv = get_kv()
    holder = await kv.get(_key(variant_id))
    if holder != cart_id:
        return None
    return await kv.ttl(_key(variant_id))


async def held_by_other(variant_id: str, cart_id: str | None) -> bool:
    holder = await get_kv().get(_key(variant_id))
    return holder is not None and holder != cart_id


async def release(variant_id: str, cart_id: str) -> None:
    kv = get_kv()
    if await kv.get(_key(variant_id)) == cart_id:
        await kv.delete(_key(variant_id))
