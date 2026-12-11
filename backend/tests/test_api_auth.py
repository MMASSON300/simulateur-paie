"""Test d'intégration de l'API : login AD simulé, rôles et permissions."""

import sys
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services import apm  # noqa: E402

engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base.metadata.create_all(bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db

AGENTS = {
    "mmasson": {
        "sAMAccountName": "mmasson",
        "givenName": "Martin",
        "sn": "Masson",
        "mail": "martin.masson@ivry94.fr",
        "department": "DSI",
        "title": "Développeur",
    },
    "rhuser": {
        "sAMAccountName": "rhuser",
        "givenName": "Rita",
        "sn": "Hamel",
        "mail": "rita.hamel@ivry94.fr",
        "department": "RH",
    },
}


def fake_authenticate(username, password):
    return {"success": username.lower() in AGENTS and password == "secret"}


def fake_get_agent(identifier):
    return AGENTS.get(str(identifier).lower())


def login(client, username):
    return client.post(
        "/api/auth/login",
        json={"username": username, "password": "secret"},
    )


def test_parcours_complet():
    with patch("app.routers.auth.ADMIN_USERS", ("mmasson",)), patch(
        "app.auth.ADMIN_PASSWORD", "admin"
    ), patch.object(apm, "authentifier_agent", fake_authenticate), patch.object(
        apm, "get_agent", fake_get_agent
    ):
        admin = TestClient(app)
        rh = TestClient(app)

        # 1. Non connecté : refus.
        assert admin.get("/api/options").status_code == 401

        # 2. Admin : connexion, rôle amorcé, pas de code nécessaire.
        r = login(admin, "mmasson")
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["user"]["roles"] == ["admin"]
        assert body["admin_unlocked"] is True
        admin_id = body["user"]["id"]

        # 3. Un compte inconnu de l'AD est refusé.
        assert login(TestClient(app), "inconnu").status_code == 401

        # 4. RH : compte créé sans rôle ; interface accessible mais saisie refusée.
        r = login(rh, "rhuser")
        assert r.status_code == 200, r.text
        assert r.json()["user"]["roles"] == []
        rh_id = r.json()["user"]["id"]
        assert rh.get("/api/options").status_code == 200
        r = rh.post("/api/simuler", json={"statut": "Titulaire"})
        assert r.status_code == 403
        assert "administrateur" in r.json()["detail"].lower()

        # 5. L'admin attribue le rôle RH.
        r = admin.post(f"/api/users/{rh_id}/roles", json={"role": "rh"})
        assert r.status_code == 200, r.text
        assert r.json()["roles"] == ["rh"]

        # 6. RH non déverrouillé : administration refusée.
        assert rh.get("/api/reference/grades").status_code == 403

        # 7. Mauvais code, puis bon code : lecture autorisée, écriture refusée.
        assert (
            rh.post("/api/auth/admin-unlock", json={"password": "faux"}).status_code
            == 401
        )
        r = rh.post("/api/auth/admin-unlock", json={"password": "admin"})
        assert r.status_code == 200, r.text
        assert rh.get("/api/reference/grades").status_code == 200
        r = rh.put(
            "/api/reference/constants/smic",
            json={"cle": "smic", "valeur": 1},
        )
        assert r.status_code == 403

        # 8. Admin : lecture et écriture.
        assert admin.get("/api/reference/grades").status_code == 200
        r = admin.put(
            "/api/reference/constants/smic",
            json={"cle": "smic", "valeur": 1900},
        )
        assert r.status_code == 200, r.text

        # 9. Impossible de retirer le dernier administrateur.
        r = admin.delete(f"/api/users/{admin_id}/roles/admin")
        assert r.status_code == 400

        # 10. L'admin peut consulter la liste des comptes.
        r = admin.get("/api/users")
        assert r.status_code == 200
        assert len(r.json()) == 2

        # 11. Déconnexion : la session n'est plus valide.
        assert admin.post("/api/auth/logout").status_code == 200
        assert admin.get("/api/options").status_code == 401


def test_login_local_developpement():
    with patch("app.routers.auth.ADMIN_USERS", ("devadmin",)), patch(
        "app.routers.auth.LOCAL_LOGIN_ENABLED", True
    ), patch("app.routers.auth.LOCAL_LOGIN_PASSWORD", "devpass"), patch.object(
        apm, "authentifier_agent", lambda u, p: {"success": False, "error": "APM"}
    ), patch.object(apm, "get_agent", lambda u: None):
        client = TestClient(app)
        r = client.post(
            "/api/auth/login", json={"username": "devadmin", "password": "devpass"}
        )
        assert r.status_code == 200, r.text
        assert r.json()["user"]["roles"] == ["admin"]

        r = client.post(
            "/api/auth/login", json={"username": "devuser", "password": "devpass"}
        )
        assert r.status_code == 200, r.text
        assert r.json()["user"]["roles"] == []

        r = client.post(
            "/api/auth/login", json={"username": "devuser", "password": "faux"}
        )
        assert r.status_code == 401


if __name__ == "__main__":
    test_parcours_complet()
    test_login_local_developpement()
    print("Tests d'intégration de l'authentification réussis.")
