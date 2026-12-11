"""Media storage behind a small interface. Local disk is used in development and the
container's volume in docker-compose; swap in an S3/GCS implementation for cloud + CDN."""

import io
import secrets
from abc import ABC, abstractmethod
from pathlib import Path

from fastapi import HTTPException, UploadFile
from PIL import Image

from app.config import get_settings

ALLOWED_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
MAX_UPLOAD_BYTES = 15 * 1024 * 1024


class MediaStorage(ABC):
    @abstractmethod
    def save(self, data: bytes, folder: str, ext: str) -> str:
        """Stores bytes and returns the public URL path."""

    @abstractmethod
    def read(self, url: str) -> bytes:
        """Reads bytes for a URL previously returned by save()."""

    @abstractmethod
    def local_path(self, url: str) -> Path | None:
        """Filesystem path if the object is on local disk, else None."""


class LocalStorage(MediaStorage):
    def __init__(self, root: str, prefix: str) -> None:
        self.root = Path(root)
        self.prefix = prefix.rstrip("/")
        self.root.mkdir(parents=True, exist_ok=True)

    def save(self, data: bytes, folder: str, ext: str) -> str:
        name = f"{secrets.token_hex(12)}.{ext}"
        target = self.root / folder / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return f"{self.prefix}/{folder}/{name}"

    def local_path(self, url: str) -> Path | None:
        if not url.startswith(self.prefix + "/"):
            return None
        rel = url[len(self.prefix) + 1 :]
        path = (self.root / rel).resolve()
        if self.root.resolve() not in path.parents:
            return None
        return path if path.exists() else None

    def read(self, url: str) -> bytes:
        path = self.local_path(url)
        if path is None:
            raise FileNotFoundError(url)
        return path.read_bytes()


_storage: MediaStorage | None = None


def get_storage() -> MediaStorage:
    global _storage
    if _storage is None:
        s = get_settings()
        _storage = LocalStorage(s.media_dir, s.media_url_prefix)
    return _storage


async def read_image_upload(file: UploadFile) -> tuple[bytes, str]:
    """Validates an uploaded image, normalises orientation/size and returns (jpeg_or_png_bytes, ext)."""
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(415, "Upload a JPEG, PNG or WebP image")
    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Image is larger than 15 MB")
    try:
        img = Image.open(io.BytesIO(data))
        img.verify()
        img = Image.open(io.BytesIO(data))
    except Exception:
        raise HTTPException(422, "That file is not a readable image")
    from PIL import ImageOps

    img = ImageOps.exif_transpose(img).convert("RGB")
    img.thumbnail((2400, 2400))
    out = io.BytesIO()
    img.save(out, "JPEG", quality=92)
    return out.getvalue(), "jpg"
