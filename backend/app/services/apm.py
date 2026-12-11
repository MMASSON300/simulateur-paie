"""Appels à l'API centrale APM (authentification Active Directory).

Aucune dépendance externe : `urllib` de la bibliothèque standard.
La confiance TLS repose sur `SSL_CERT_FILE` (certificat Ville monté dans le
conteneur), jamais sur la désactivation de la vérification.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request

from ..config import APM_API_KEY, APM_API_URL


class ApmError(Exception):
    """Erreur de configuration ou d'appel à l'APM."""


def _request(
    method: str,
    path: str,
    payload: dict | None = None,
    params: dict | None = None,
) -> object:
    if not APM_API_KEY:
        raise ApmError("APM non configuré (APM_API_KEY absente)")

    url = APM_API_URL.rstrip("/") + path
    if params:
        url += "?" + urllib.parse.urlencode(params)

    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    request = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={
            "X-API-KEY": APM_API_KEY,
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        body = response.read().decode("utf-8")
    return json.loads(body) if body else None


def authentifier_agent(username: str, password: str) -> dict:
    """Vérifie les identifiants AD. Renvoie toujours un dict, sans exception."""
    try:
        data = _request(
            "POST",
            "/api/v1/ad/authenticate",
            {"username": username, "password": password},
        )
    except ApmError as exc:
        return {"success": False, "error": str(exc)}
    except urllib.error.HTTPError as exc:
        if exc.code in (400, 401, 403):
            return {"success": False, "error": "Identifiants invalides"}
        return {"success": False, "error": "Service d'authentification indisponible"}
    except (urllib.error.URLError, OSError, ValueError):
        return {"success": False, "error": "Service d'authentification indisponible"}

    if isinstance(data, dict) and data.get("success") is False:
        return {
            "success": False,
            "error": data.get("error") or "Identifiants invalides",
        }
    result = {"success": True}
    if isinstance(data, dict):
        result.update(data)
    return result


def get_agent(identifier: str) -> object | None:
    """Récupère la fiche agent (nom, mail, service…). None si indisponible."""
    try:
        return _request("GET", "/api/v1/ad/user", params={"identifier": identifier})
    except Exception:  # l'identification ne doit pas échouer si la fiche manque
        return None


def _texte(value: object) -> str | None:
    if isinstance(value, list):
        value = value[0] if value else None
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def normaliser_agent(agent: object, username: str) -> dict:
    """Normalise la réponse de `/ad/user` (liste de comptes proches)."""
    if isinstance(agent, list):
        liste = agent
    elif isinstance(agent, dict):
        liste = [agent.get("user") or agent]
    else:
        liste = []

    login = username.lower()
    match = None
    for item in liste:
        if not isinstance(item, dict):
            continue
        if (_texte(item.get("sAMAccountName")) or "").lower() == login:
            match = item
            break
    if match is None and len(liste) == 1 and isinstance(liste[0], dict):
        match = liste[0]
    if match is None:
        return {}

    prenom = _texte(match.get("givenName"))
    nom = _texte(match.get("sn"))
    display_name = (
        " ".join(part for part in (prenom, nom) if part)
        or _texte(match.get("displayName"))
        or _texte(match.get("cn"))
        or username
    )

    direction = (
        _texte(match.get("company"))
        or _texte(match.get("description"))
        or _texte(match.get("department"))
    )
    service = _texte(match.get("department"))
    if service == direction:
        service = None

    return {
        "display_name": display_name,
        "email": _texte(match.get("mail")) or _texte(match.get("userPrincipalName")),
        "direction": direction,
        "service": service,
        "job_title": _texte(match.get("title")),
    }
