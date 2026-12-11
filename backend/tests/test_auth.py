"""Tests de l'authentification et des rôles (sans appel réseau à l'APM)."""

import sys
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi import HTTPException  # noqa: E402

from app.auth import (  # noqa: E402
    CurrentUser,
    create_session_token,
    create_unlock_token,
    require_admin_view,
    verify_token,
)
from app.config import SESSION_TTL  # noqa: E402
from app.services.apm import normaliser_agent  # noqa: E402


def test_session_token():
    token = create_session_token(42)
    data = verify_token(token, "session")
    assert data is not None
    user_id, exp = data
    assert user_id == 42
    assert exp > 0
    # Un jeton de session n'est pas un jeton de déverrouillage.
    assert verify_token(token, "unlock") is None
    assert verify_token(token, "autre") is None


def test_token_expiration():
    with patch("app.auth.time.time", return_value=1_000_000):
        token = create_session_token(7)
    with patch("app.auth.time.time", return_value=1_000_000 + SESSION_TTL + 1):
        assert verify_token(token, "session") is None


def test_unlock_token():
    with patch("app.auth.time.time", return_value=1_000_000):
        token = create_unlock_token(7, 1_000_000 + SESSION_TTL)
        data = verify_token(token, "unlock")
        assert data is not None and data[0] == 7
        assert verify_token(token, "session") is None


def test_token_altere():
    token = create_session_token(1)
    altered = token[:-1] + ("A" if token[-1] != "A" else "B")
    assert verify_token(altered, "session") is None
    assert verify_token("nimporte-quoi", "session") is None


def test_normaliser_agent():
    agent = [
        {
            "sAMAccountName": "mmasson",
            "givenName": "Martin",
            "sn": "Masson",
            "mail": "martin.masson@ivry94.fr",
            "company": "DSI",
            "department": "DSI",
            "title": "Développeur",
        }
    ]
    info = normaliser_agent(agent, "MMASSON")
    assert info["display_name"] == "Martin Masson"
    assert info["email"] == "martin.masson@ivry94.fr"
    assert info["direction"] == "DSI"
    assert info["service"] is None  # identique à la direction
    assert info["job_title"] == "Développeur"
    # Fiche absente : dict vide (le login sert de nom).
    assert normaliser_agent(None, "mmasson") == {}


def test_acces_administration():
    admin = CurrentUser(id=1, ad_username="admin", display_name="Admin", roles=["admin"])
    assert require_admin_view(admin).id == 1

    rh_unlocked = CurrentUser(
        id=2, ad_username="rh", display_name="RH", roles=["rh"], admin_unlocked=True
    )
    assert require_admin_view(rh_unlocked).id == 2

    rh_locked = CurrentUser(
        id=3, ad_username="rh2", display_name="RH 2", roles=["rh"], admin_unlocked=False
    )
    try:
        require_admin_view(rh_locked)
        raise AssertionError("un RH non déverrouillé ne doit pas accéder")
    except HTTPException as exc:
        assert exc.status_code == 403

    sans_role = CurrentUser(id=4, ad_username="user", display_name="User", roles=[])
    try:
        require_admin_view(sans_role)
        raise AssertionError("un compte sans rôle ne doit pas accéder")
    except HTTPException as exc:
        assert exc.status_code == 403


if __name__ == "__main__":
    test_session_token()
    test_token_expiration()
    test_unlock_token()
    test_token_altere()
    test_normaliser_agent()
    test_acces_administration()
    print("Tous les tests d'authentification sont passés.")
