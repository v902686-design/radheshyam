from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.models import Role, User
from app.schemas import (
    LoginIn,
    OtpSendIn,
    OtpVerifyIn,
    ProfileUpdateIn,
    RefreshIn,
    RegisterIn,
    TokenOut,
    UserOut,
)
from app.security import (
    DB,
    CurrentUser,
    create_access_token,
    create_refresh_token,
    hash_password,
    revoke_refresh_token,
    rotate_refresh_token,
    verify_password,
)
from app.services import otp

router = APIRouter(prefix="/api/auth", tags=["auth"])


async def _tokens(user: User) -> TokenOut:
    return TokenOut(
        access_token=create_access_token(user),
        refresh_token=await create_refresh_token(user),
        user=UserOut.model_validate(user),
    )


@router.post("/register", response_model=TokenOut)
async def register(body: RegisterIn, db: DB):
    email = body.email.lower()
    if (await db.execute(select(User).where(User.email == email))).scalar_one_or_none():
        raise HTTPException(409, "An account with this email already exists")
    phone = otp.normalise_phone(body.phone) if body.phone else None
    if phone and (await db.execute(select(User).where(User.phone == phone))).scalar_one_or_none():
        raise HTTPException(409, "This phone number is already linked to an account. Sign in with OTP.")
    user = User(name=body.name.strip(), email=email, phone=phone, password_hash=hash_password(body.password))
    db.add(user)
    await db.commit()
    return await _tokens(user)


@router.post("/login", response_model=TokenOut)
async def login(body: LoginIn, db: DB):
    user = (await db.execute(select(User).where(User.email == body.email.lower()))).scalar_one_or_none()
    if user is None or not verify_password(body.password, user.password_hash) or not user.is_active:
        raise HTTPException(401, "Incorrect email or password")
    return await _tokens(user)


@router.post("/otp/send")
async def send_login_otp(body: OtpSendIn, db: DB):
    return await otp.send_otp(db, "login", body.phone)


@router.post("/otp/verify", response_model=TokenOut)
async def verify_login_otp(body: OtpVerifyIn, db: DB):
    phone = await otp.verify_otp("login", body.phone, body.code)
    user = (await db.execute(select(User).where(User.phone == phone))).scalar_one_or_none()
    if user is None:
        user = User(name=(body.name or "").strip(), phone=phone, role=Role.CUSTOMER)
        db.add(user)
        await db.commit()
    if not user.is_active:
        raise HTTPException(403, "Account disabled")
    return await _tokens(user)


@router.post("/refresh", response_model=TokenOut)
async def refresh(body: RefreshIn, db: DB):
    user_id = await rotate_refresh_token(body.refresh_token)
    user = await db.get(User, user_id)
    if user is None or not user.is_active:
        raise HTTPException(401, "User not found")
    return await _tokens(user)


@router.post("/logout")
async def logout(body: RefreshIn):
    await revoke_refresh_token(body.refresh_token)
    return {"ok": True}


@router.get("/me", response_model=UserOut)
async def me(user: CurrentUser):
    return user


@router.patch("/me", response_model=UserOut)
async def update_me(body: ProfileUpdateIn, user: CurrentUser, db: DB):
    if body.name is not None:
        user.name = body.name.strip()
    db.add(user)
    await db.commit()
    return user
