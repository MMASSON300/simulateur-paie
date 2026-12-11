"""Modèles ORM des données de référence et des comptes."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


def _utcnow() -> datetime:
    """Horodatage UTC naïf (compatible SQLite)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ad_username: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    display_name: Mapped[str] = mapped_column(String(200))
    email: Mapped[str | None] = mapped_column(String(200), nullable=True)
    direction: Mapped[str | None] = mapped_column(String(200), nullable=True)
    service: Mapped[str | None] = mapped_column(String(200), nullable=True)
    job_title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_utcnow)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class UserRole(Base):
    __tablename__ = "user_roles"
    __table_args__ = (CheckConstraint("role IN ('admin','rh')", name="ck_user_role"),)

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    role: Mapped[str] = mapped_column(String(20), primary_key=True)
    granted_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    granted_at: Mapped[datetime] = mapped_column(DateTime, default=_utcnow)


class Grade(Base):
    __tablename__ = "grades"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    filiere: Mapped[str] = mapped_column(String, nullable=True)
    cadre: Mapped[str] = mapped_column(String, nullable=True)
    grade: Mapped[str] = mapped_column(String, index=True)
    echelon: Mapped[int] = mapped_column(Integer)
    im: Mapped[float] = mapped_column(Float)
    categorie: Mapped[str] = mapped_column(String, nullable=True)


class Ifse(Base):
    __tablename__ = "ifse"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code_regime: Mapped[str] = mapped_column(String, nullable=True)
    regime: Mapped[str] = mapped_column(String, index=True)
    grade_code: Mapped[str] = mapped_column(String, nullable=True)
    grade: Mapped[str] = mapped_column(String, index=True)
    montant: Mapped[float] = mapped_column(Float)


class SftParam(Base):
    __tablename__ = "sft_params"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    enfants: Mapped[int] = mapped_column(Integer, unique=True)
    element_fixe: Mapped[float] = mapped_column(Float)
    element_proportionnel: Mapped[float | None] = mapped_column(Float, nullable=True)


class Constant(Base):
    __tablename__ = "constants"

    cle: Mapped[str] = mapped_column(String, primary_key=True)
    valeur: Mapped[float] = mapped_column(Float)


class TempsPartiel(Base):
    __tablename__ = "temps_partiel"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    quotite: Mapped[float] = mapped_column(Float, unique=True)
    facteur: Mapped[float] = mapped_column(Float)


class TransfertPrimePoint(Base):
    __tablename__ = "transfert_prime_point"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    categorie: Mapped[str] = mapped_column(String, unique=True)
    montant_annuel: Mapped[float] = mapped_column(Float)
