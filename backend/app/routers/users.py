"""Gestion des comptes et des rôles (réservée aux administrateurs)."""

from __future__ import annotations

from datetime import timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from .. import models
from ..auth import CurrentUser, require_admin
from ..database import get_db
from ..schemas import RoleIn, UserOut

router = APIRouter(prefix="/api/users", tags=["users"])

ROLES = ("admin", "rh")


def _roles_par_user(db: Session) -> dict[int, list[str]]:
    result: dict[int, list[str]] = {}
    for row in db.query(models.UserRole).all():
        result.setdefault(row.user_id, []).append(row.role)
    return result


def _out(user: models.User, roles: dict[int, list[str]]) -> UserOut:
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
        roles=sorted(roles.get(user.id, [])),
        last_login_at=last_login,
    )


@router.get("", response_model=list[UserOut])
def list_users(
    q: str | None = None,
    limit: int = 200,
    offset: int = 0,
    _: CurrentUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = db.query(models.User)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                models.User.ad_username.ilike(like),
                models.User.display_name.ilike(like),
                models.User.email.ilike(like),
                models.User.service.ilike(like),
            )
        )
    users = (
        query.order_by(models.User.display_name.asc())
        .offset(max(0, offset))
        .limit(max(1, min(limit, 1000)))
        .all()
    )
    roles = _roles_par_user(db)
    return [_out(user, roles) for user in users]


@router.post("/{user_id}/roles", response_model=UserOut)
def grant_role(
    user_id: int,
    payload: RoleIn,
    admin: CurrentUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.get(models.User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable")

    exists = (
        db.query(models.UserRole)
        .filter(
            models.UserRole.user_id == user_id,
            models.UserRole.role == payload.role,
        )
        .first()
    )
    if exists is None:
        db.add(
            models.UserRole(
                user_id=user_id,
                role=payload.role,
                granted_by=admin.id,
            )
        )
        db.commit()

    roles = _roles_par_user(db)
    return _out(user, roles)


@router.delete("/{user_id}/roles/{role}", response_model=UserOut)
def revoke_role(
    user_id: int,
    role: str,
    _: CurrentUser = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if role not in ROLES:
        raise HTTPException(status_code=400, detail="Rôle invalide")

    user = db.get(models.User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable")

    row = (
        db.query(models.UserRole)
        .filter(
            models.UserRole.user_id == user_id,
            models.UserRole.role == role,
        )
        .first()
    )
    if row is None:
        roles = _roles_par_user(db)
        return _out(user, roles)

    if role == "admin":
        admins = db.query(models.UserRole).filter(models.UserRole.role == "admin").count()
        if admins <= 1:
            raise HTTPException(
                status_code=400,
                detail="Impossible de retirer le dernier administrateur",
            )

    db.delete(row)
    db.commit()

    roles = _roles_par_user(db)
    return _out(user, roles)
