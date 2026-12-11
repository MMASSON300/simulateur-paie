"""Configuration de l'application."""

from __future__ import annotations

import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent

# Charge les variables d'environnement depuis backend/.env (si présent).
load_dotenv(BASE_DIR / ".env")

# Base SQLite par défaut (facilement remplaçable par Postgres via DATABASE_URL).
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'paie.db'}")

# Mot de passe/code d'accès à l'administration (utilisé pour les comptes RH).
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "admin")

# Durée de validité d'une session (secondes). Fixe : 1 heure par défaut.
SESSION_TTL = int(os.getenv("SESSION_TTL", "3600"))

# --- API centrale APM (authentification Active Directory) ---
APM_API_URL = os.getenv("APM_API_URL", "https://api.ivry.local")
APM_API_KEY = os.getenv("APM_API_KEY", "")

# Secret de signature des jetons de session. En production, le définir dans .env.
# À défaut, un secret aléatoire est généré à chaque démarrage (sessions invalidées
# au redémarrage) : acceptable en développement uniquement.
JWT_SECRET = os.getenv("JWT_SECRET") or secrets.token_hex(32)

# Identifiants AD qui reçoivent automatiquement le rôle admin à leur première
# connexion (amorçage de la production). Liste séparée par des virgules.
ADMIN_USERS = tuple(
    s.strip().lower() for s in os.getenv("ADMIN_USERS", "").split(",") if s.strip()
)

# Cookie de session : Secure à activer dès que l'application est servie en HTTPS.
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() in ("1", "true", "yes", "on")
COOKIE_SESSION = "sp_session"
COOKIE_UNLOCK = "sp_admin_unlock"

# --- Connexion locale de développement (JAMAIS en production) ---
# Si LOCAL_LOGIN_ENABLED=true, un mot de passe partagé permet de créer des
# comptes de test (n'importe quel identifiant) sans passer par l'APM.
LOCAL_LOGIN_ENABLED = os.getenv("LOCAL_LOGIN_ENABLED", "false").lower() in (
    "1",
    "true",
    "yes",
    "on",
)
LOCAL_LOGIN_PASSWORD = os.getenv("LOCAL_LOGIN_PASSWORD", "")
