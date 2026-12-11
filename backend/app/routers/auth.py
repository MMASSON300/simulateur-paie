"""Routes d'authentification (AD via APM, session, déverrouillage RH)."""

from __future__ import annotations

import hmac
import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from .. import models
from ..auth import (
    CurrentUser,
    check_password,
    clear_auth_cookies,
    create_session_token,
    create_unlock_token,
    get_current_user,
    require_user,
    set_session_cookie,
    set_unlock_cookie,
)
from ..config import ADMIN_USERS, LOCAL_LOGIN_ENABLED, LOCAL_LOGIN_PASSWORD
from ..database import get_db
from ..schemas import (
    AdminUnlockRequest,
    LoginRequest,
    LoginResponse,
    MeResponse,
    UserOut,
)
from ..services import apm

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def user_out(db: Session, user: models.User) -> UserOut:
    roles = [
        r.role
        for r in db.query(models.UserRole).filter(models.UserRole.user_id == user.id).all()
    ]
    last_login = user.last_login_at
    if last_login is not None and last_login.tzinfo is None:
        last_login = last_login.replace(tzinfo=timezone.utc)
    return UserOut(
        id=user.id,
        ad_username=user.ad_username,
        display_name=user.display_name,
        email=user.email,
        direction=user.direction,
        service=user.service,
        job_title=user.job_title,
        roles=sorted(roles),
        last_login_at=last_login,
    )


def _upsert_user(db: Session, username: str, info: dict) -> models.User:
    login = username.strip().lower()
    user = (
        db.query(models.User).filter(models.User.ad_username == login).one_or_none()
    )
    if user is None:
        user = models.User(
            ad_username=login,
            display_name=info.get("display_name") or username,
        )
        db.add(user)
        db.flush()
    else:
        for field in ("display_name", "email", "direction", "service", "job_title"):
            value = info.get(field)
            if value:
                setattr(user, field, value)
    user.last_login_at = _utcnow()
    db.flush()
    return user


def _bootstrap_admin(db: Session, user: models.User) -> None:
    """Les identifiants listés dans ADMIN_USERS reçoivent Admin à leur connexion."""
    if user.ad_username.lower() not in ADMIN_USERS:
        return
    exists = (
        db.query(models.UserRole)
        .filter(
            models.UserRole.user_id == user.id,
            models.UserRole.role == "admin",
        )
        .first()
    )
    if exists is None:
        db.add(models.UserRole(user_id=user.id, role="admin", granted_by=None))


@router.post("/login", response_model=LoginResponse)
def login(
    payload: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    username = payload.username.strip()
    if not username or not payload.password:
        raise HTTPException(status_code=400, detail="Identifiant et mot de passe requis")

    auth = apm.authentifier_agent(username, payload.password)
    if auth.get("success"):
        info = apm.normaliser_agent(apm.get_agent(username), username)
    elif (
        LOCAL_LOGIN_ENABLED
        and LOCAL_LOGIN_PASSWORD
        and hmac.compare_digest(payload.password, LOCAL_LOGIN_PASSWORD)
    ):
        # Mode développement : APM ignoré, compte créé avec le login comme nom.
        info = {}
    else:
        raise HTTPException(
            status_code=401,
            detail=auth.get("error") or "Identifiants invalides",
        )
    user = _upsert_user(db, username, info)
    _bootstrap_admin(db, user)
    db.commit()
    db.refresh(user)

    set_session_cookie(response, create_session_token(user.id))
    out = user_out(db, user)
    return {"user": out, "admin_unlocked": "admin" in out.roles}


@router.post("/logout")
def logout(response: Response):
    clear_auth_cookies(response)
    return {"status": "ok"}


@router.get("/me", response_model=MeResponse)
def me(
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db_user = db.get(models.User, user.id)
    if db_user is None:
        raise HTTPException(status_code=401, detail="Utilisateur inconnu")
    out = user_out(db, db_user)
    return {
        "user": out,
        "admin_unlocked": "admin" in out.roles or user.admin_unlocked,
    }


@router.post("/admin-unlock", response_model=MeResponse)
def admin_unlock(
    payload: AdminUnlockRequest,
    response: Response,
    user: CurrentUser = Depends(require_user),
    db: Session = Depends(get_db),
):
    """Déverrouille l'administration pour un compte RH avec le code admin."""
    if "admin" not in user.roles and "rh" not in user.roles:
        raise HTTPException(status_code=403, detail="Accès à l'administration requis")

    if "admin" not in user.roles:
        if not check_password(payload.password):
            raise HTTPException(status_code=401, detail="Code administrateur incorrect")
        token = create_unlock_token(user.id, user.session_exp)
        set_unlock_cookie(response, token, max_age=user.session_exp - int(time.time()))

    db_user = db.get(models.User, user.id)
    if db_user is None:
        raise HTTPException(status_code=401, detail="Utilisateur inconnu")
    return {"user": user_out(db, db_user), "admin_unlocked": True}
