"""Password hashing, JWT access/refresh tokens and role-based FastAPI dependencies."""

import secrets
from datetime import datetime, timedelta, timezone
from typing import Annotated

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.kv import get_kv
from app.models import Role, User

ALGORITHM = "HS256"
_bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode()[:72], bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str | None) -> bool:
    if not hashed:
        return False
    try:
        return bcrypt.checkpw(password.encode()[:72], hashed.encode())
    except ValueError:
        return False


def _encode(payload: dict) -> str:
    return jwt.encode(payload, get_settings().secret_key, algorithm=ALGORITHM)


def create_access_token(user: User) -> str:
    s = get_settings()
    now = datetime.now(timezone.utc)
    return _encode(
        {
            "sub": user.id,
            "role": user.role,
            "type": "access",
            "iat": now,
            "exp": now + timedelta(minutes=s.access_token_minutes),
        }
    )


async def create_refresh_token(user: User) -> str:
    s = get_settings()
    now = datetime.now(timezone.utc)
    jti = secrets.token_urlsafe(16)
    ttl = s.refresh_token_days * 86400
    await get_kv().set(f"refresh:{jti}", user.id, ttl=ttl)
    return _encode(
        {"sub": user.id, "type": "refresh", "jti": jti, "iat": now, "exp": now + timedelta(seconds=ttl)}
    )


def decode_token(token: str, expected_type: str) -> dict:
    try:
        payload = jwt.decode(token, get_settings().secret_key, algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token expired")
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token")
    if payload.get("type") != expected_type:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong token type")
    return payload


async def rotate_refresh_token(token: str) -> str:
    """Validates a refresh token, revokes it and returns the user id (one-time use)."""
    payload = decode_token(token, "refresh")
    kv = get_kv()
    key = f"refresh:{payload['jti']}"
    user_id = await kv.get(key)
    if user_id is None or user_id != payload["sub"]:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Refresh token revoked")
    await kv.delete(key)
    return user_id


async def revoke_refresh_token(token: str) -> None:
    try:
        payload = decode_token(token, "refresh")
    except HTTPException:
        return
    await get_kv().delete(f"refresh:{payload['jti']}")


async def get_optional_user(
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User | None:
    if creds is None:
        return None
    payload = decode_token(creds.credentials, "access")
    user = await db.get(User, payload["sub"])
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User not found")
    return user


async def get_current_user(user: Annotated[User | None, Depends(get_optional_user)]) -> User:
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sign in required")
    return user


def require_roles(*roles: Role):
    async def checker(user: Annotated[User, Depends(get_current_user)]) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "You do not have access to this area")
        return user

    return checker


CurrentUser = Annotated[User, Depends(get_current_user)]
OptionalUser = Annotated[User | None, Depends(get_optional_user)]
AdminUser = Annotated[User, Depends(require_roles(Role.ADMIN))]
WorkshopUser = Annotated[User, Depends(require_roles(Role.ADMIN, Role.TAILOR))]
DB = Annotated[AsyncSession, Depends(get_db)]
