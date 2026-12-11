"""Small key-value facade used for OTPs, refresh-token allowlists and inventory locks.

Uses Redis when REDIS_URL is set; otherwise an in-process store with TTLs so local
development works without Redis. The memory store is only correct for a single process.
"""

import asyncio
import time
from typing import Protocol

from app.config import get_settings


class KVStore(Protocol):
    async def get(self, key: str) -> str | None: ...
    async def set(self, key: str, value: str, ttl: int | None = None) -> None: ...
    async def set_nx(self, key: str, value: str, ttl: int) -> bool: ...
    async def delete(self, key: str) -> None: ...
    async def incr(self, key: str, ttl: int) -> int: ...
    async def ttl(self, key: str) -> int: ...
    async def expire(self, key: str, ttl: int) -> None: ...


class MemoryKV:
    def __init__(self) -> None:
        self._data: dict[str, tuple[str, float | None]] = {}
        self._lock = asyncio.Lock()

    def _live(self, key: str) -> tuple[str, float | None] | None:
        item = self._data.get(key)
        if item is None:
            return None
        _, exp = item
        if exp is not None and exp <= time.monotonic():
            self._data.pop(key, None)
            return None
        return item

    async def get(self, key: str) -> str | None:
        item = self._live(key)
        return item[0] if item else None

    async def set(self, key: str, value: str, ttl: int | None = None) -> None:
        self._data[key] = (value, time.monotonic() + ttl if ttl else None)

    async def set_nx(self, key: str, value: str, ttl: int) -> bool:
        async with self._lock:
            if self._live(key) is not None:
                return False
            self._data[key] = (value, time.monotonic() + ttl)
            return True

    async def delete(self, key: str) -> None:
        self._data.pop(key, None)

    async def incr(self, key: str, ttl: int) -> int:
        async with self._lock:
            item = self._live(key)
            if item is None:
                self._data[key] = ("1", time.monotonic() + ttl)
                return 1
            value = int(item[0]) + 1
            self._data[key] = (str(value), item[1])
            return value

    async def ttl(self, key: str) -> int:
        item = self._live(key)
        if item is None:
            return -2
        if item[1] is None:
            return -1
        return max(0, int(item[1] - time.monotonic()))

    async def expire(self, key: str, ttl: int) -> None:
        item = self._live(key)
        if item is not None:
            self._data[key] = (item[0], time.monotonic() + ttl)


class RedisKV:
    def __init__(self, url: str) -> None:
        from redis import asyncio as aioredis

        self._r = aioredis.from_url(url, decode_responses=True)

    async def get(self, key: str) -> str | None:
        return await self._r.get(key)

    async def set(self, key: str, value: str, ttl: int | None = None) -> None:
        await self._r.set(key, value, ex=ttl)

    async def set_nx(self, key: str, value: str, ttl: int) -> bool:
        return bool(await self._r.set(key, value, ex=ttl, nx=True))

    async def delete(self, key: str) -> None:
        await self._r.delete(key)

    async def incr(self, key: str, ttl: int) -> int:
        pipe = self._r.pipeline()
        pipe.incr(key)
        pipe.expire(key, ttl, nx=True)
        value, _ = await pipe.execute()
        return int(value)

    async def ttl(self, key: str) -> int:
        return int(await self._r.ttl(key))

    async def expire(self, key: str, ttl: int) -> None:
        await self._r.expire(key, ttl)


_store: KVStore | None = None


def get_kv() -> KVStore:
    global _store
    if _store is None:
        url = get_settings().redis_url
        _store = RedisKV(url) if url else MemoryKV()
    return _store
