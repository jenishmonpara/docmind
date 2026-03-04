import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.config import settings
from app.database import get_db
from app.models.user import User
from app.schemas.auth import GoogleAuthRequest, TokenResponse, UserOut
from app.utils.auth import create_access_token, get_current_user

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/google", response_model=TokenResponse)
async def google_auth(
    payload: GoogleAuthRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Exchange a Google id_token for a DocMind JWT.
    Called by the frontend NextAuth callback after Google OAuth completes.
    """
    try:
        idinfo = id_token.verify_oauth2_token(
            payload.id_token,
            google_requests.Request(),
            settings.google_client_id,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid Google token: {exc}",
        )

    google_user_id: str = idinfo["sub"]
    email: str = idinfo.get("email", "")
    name: str = idinfo.get("name", email)
    picture: str = idinfo.get("picture", "")

    # Find or create user
    result = await db.execute(select(User).where(User.google_id == google_user_id))
    user = result.scalar_one_or_none()

    if not user:
        user = User(
            id=str(uuid.uuid4()),
            email=email,
            name=name,
            picture=picture,
            google_id=google_user_id,
        )
        db.add(user)
    else:
        user.name = name
        user.picture = picture

    await db.commit()
    await db.refresh(user)

    access_token = create_access_token({"sub": user.id, "email": user.email})
    return TokenResponse(
        access_token=access_token,
        user=UserOut.model_validate(user),
    )


@router.get("/me", response_model=UserOut)
async def get_me(
    current_user: User = Depends(get_current_user),
):
    return UserOut.model_validate(current_user)
