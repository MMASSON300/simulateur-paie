"""Authentification par session (cookie HttpOnly) et contrôle des rôles.

Le jeton de session est signé en HMAC-SHA256 (bibliothèque standard) et contient
l'identifiant de l'utilisateur et une date d'expiration fixe. Les rôles ne sont
pas stockés dans le jeton : ils sont relus en base à chaque requête, afin qu'une
attribution ou un retrait de rôle s'applique immédiatement.

Le code administrateur (`ADMIN_PASSWORD`) reste utilisé pour déverrouiller
l'administration avec un compte RH ; un compte Admin n'en a pas besoin.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import time
from dataclasses import dataclass, field

from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from . import models
from .config import (
    ADMIN_PASSWORD,
    COOKIE_SECURE,
    COOKIE_SESSION,
    COOKIE_UNLOCK,
    JWT_SECRET,
    SESSION_TTL,
)
from .database import get_db


# --- Jetons signés ---------------------------------------------------------


def _sign(payload: str) -> str:
    return hmac.new(
        JWT_SECRET.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256
    ).hexdigest()


def _encode(payload: str) -> str:
    raw = f"{payload}.{_sign(payload)}".encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii")


def _decode(token: str | None, kind: str) -> tuple[int, int] | None:
    """Renvoie (user_id, expiration) si le jeton est valide, sinon None."""
    if not token:
        return None
    try:
        raw = base64.urlsafe_b64decode(token.encode("ascii")).decode("utf-8")
        payload, sig = raw.rsplit(".", 1)
        if not hmac.compare_digest(_sign(payload), sig):
            return None
        token_kind, user_id, exp = payload.split(":", 2)
        if token_kind != kind:
            return None
        if int(exp) <= int(time.time()):
            return None
        return int(user_id), int(exp)
    except (ValueError, TypeError, UnicodeDecodeError):
        return None


def create_session_token(user_id: int) -> str:
    exp = int(time.time()) + SESSION_TTL
    return _encode(f"session:{user_id}:{exp}")


def create_unlock_token(user_id: int, exp: int) -> str:
    return _encode(f"unlock:{user_id}:{int(exp)}")


def verify_token(token: str | None, kind: str) -> tuple[int, int] | None:
    return _decode(token, kind)


# --- Cookies ---------------------------------------------------------------


def set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        COOKIE_SESSION,
        token,
        max_age=SESSION_TTL,
        httponly=True,
        samesite="lax",
        secure=COOKIE_SECURE,
        path="/",
    )


def set_unlock_cookie(response: Response, token: str, max_age: int) -> None:
    response.set_cookie(
        COOKIE_UNLOCK,
        token,
        max_age=max(1, max_age),
        httponly=True,
        samesite="lax",
        secure=COOKIE_SECURE,
        path="/",
    )


def clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(COOKIE_SESSION, path="/")
    response.delete_cookie(COOKIE_UNLOCK, path="/")


# --- Utilisateur courant ---------------------------------------------------


@dataclass
class CurrentUser:
    id: int
    ad_username: str
    display_name: str
    email: str | None = None
    direction: str | None = None
    service: str | None = None
    job_title: str | None = None
    roles: list[str] = field(default_factory=list)
    session_exp: int = 0
    admin_unlocked: bool = False


def _load_user(db: Session, user_id: int) -> CurrentUser | None:
    user = db.get(models.User, user_id)
    if user is None:
        return None
    roles = [
        r.role
        for r in db.query(models.UserRole).filter(models.UserRole.user_id == user_id).all()
    ]
    return CurrentUser(
        id=user.id,
        ad_username=user.ad_username,
        display_name=user.display_name,
        email=user.email,
        direction=user.direction,
        service=user.service,
        job_title=user.job_title,
        roles=roles,
    )


def get_current_user(
    request: Request, db: Session = Depends(get_db)
) -> CurrentUser:
    data = verify_token(request.cookies.get(COOKIE_SESSION), "session")
    if data is None:
        raise HTTPException(status_code=401, detail="Authentification requise")
    user_id, exp = data
    user = _load_user(db, user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="Utilisateur inconnu")
    user.session_exp = exp
    unlock = verify_token(request.cookies.get(COOKIE_UNLOCK), "unlock")
    user.admin_unlocked = bool(unlock and unlock[0] == user_id)
    return user


def require_user(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    return user


def require_admin(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    if "admin" not in user.roles:
        raise HTTPException(status_code=403, detail="Droits insuffisants")
    return user


def require_admin_view(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    """Consultation de l'administration : Admin, ou RH après saisie du code."""
    if "admin" in user.roles:
        return user
    if "rh" in user.roles and user.admin_unlocked:
        return user
    raise HTTPException(status_code=403, detail="Accès à l'administration requis")


# --- Code administrateur (comptes RH) --------------------------------------


def check_password(password: str) -> bool:
    return hmac.compare_digest(password, ADMIN_PASSWORD)
