#!/bin/sh
set -e

# Répertoire de données (base SQLite persistante).
mkdir -p /data

# Certificat public de l'APM, monté depuis le serveur (jamais dans l'image).
# On l'ajoute au bundle CA système pour garder la vérification TLS active.
if [ -f /app/certs/ivry-wildcard.pem ]; then
    cat /etc/ssl/certs/ca-certificates.crt /app/certs/ivry-wildcard.pem > /tmp/ca-bundle.pem
    export SSL_CERT_FILE=/tmp/ca-bundle.pem
    echo "[certs] certificat APM (ivry-wildcard.pem) intégré au bundle CA"
else
    echo "[certs] ATTENTION : /app/certs/ivry-wildcard.pem absent — les appels à l'APM échoueront"
fi

# Initialise la base au premier démarrage (idempotent : ignoré si déjà remplie).
python -m app.seed

# Lance l'application.
exec uvicorn app.main:app --host 0.0.0.0 --port 8000
