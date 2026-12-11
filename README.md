# Simulateur de salaire — Fonction publique territoriale

Application web de simulation de bulletin de paie pour les agents de la fonction publique
territoriale (titulaires et contractuels), transcrite fidèlement depuis le classeur Excel
`Simulateur de salaire 2026.10.xlsm`.

Elle calcule le traitement indiciaire brut, les primes (NBI, IFSE, SFT, Ségur/CTI, prime grand
âge, prime de fin d'année), les indemnités (résidence, différentielle SMIC, compensatrice CSG)
et les cotisations salariales (CNRACL, RAFP, IRCANTEC, SS vieillesse, CSG/RDS), jusqu'au net
à payer.

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Architecture](#architecture)
- [Prérequis](#prérequis)
- [Déploiement sur serveur Windows (hors-ligne)](#déploiement-sur-serveur-windows-hors-ligne)
- [Déploiement avec Docker (local)](#déploiement-avec-docker-local)
- [Installation locale (développement)](#installation-locale-développement)
- [Configuration](#configuration)
- [Interface d'administration](#interface-dadministration)
- [API](#api)
- [Tests](#tests)
- [Fidélité au classeur Excel](#fidélité-au-classeur-excel)
- [Mise à jour des données de référence](#mise-à-jour-des-données-de-référence)

## Fonctionnalités

- **Simulation en temps réel** : saisie des paramètres de l'agent (statut, filière → cadre
  d'emploi → grade, échelon, quotité de temps de travail, NBI, nombre d'enfants, régime IFSE,
  primes) et calcul instantané du bulletin.
- **Bulletin détaillé** : éléments de rémunération, cotisations salariales, net à payer
  (avant prélèvement à la source), montants mensuels et annuels (prime de fin d'année incluse).
- **Titulaires et contractuels** : régimes CNRACL/RAFP ou régime général + IRCANTEC selon le
  statut.
- **Authentification Active Directory** : connexion avec l'identifiant Ville via l'API centrale
  APM, comptes créés automatiquement à la première connexion, rôles **Admin** et **RH**.
- **Administration protégée** : rôle Admin (accès complet) ou RH (consultation après saisie du
  code administrateur) ; édition des grilles indiciaires, régimes IFSE, supplément familial,
  constantes et paramètres de temps partiel, avec filtres et recherche.
- **Déploiement conteneurisé** : une seule image Docker contenant l'application complète.
- **Package hors-ligne pour serveur** : une Release GitHub embarque tout le nécessaire
  (installateur Python, paquets, frontend compilé) pour installer sur un serveur sans Internet.
- **Frontend autonome** : polices et icônes embarquées (aucune dépendance à Google Fonts).

## Architecture

| Composant | Technologie | Rôle |
|-----------|-------------|------|
| Backend | Python 3.12+, FastAPI, SQLAlchemy (SQLite) | API REST, moteur de calcul, persistance, authentification AD |
| Frontend | React, TypeScript, Vite | Interface de simulation et d'administration |
| Données | SQLite + JSON de seed | Grilles, régimes IFSE, SFT, constantes, comptes et rôles |
| Accès | Nginx (proxy HTTPS) | Publication de l'application en HTTPS |

Structure du dépôt :

```
.
├── Dockerfile               # image unique (backend + frontend compilé)
├── docker-compose.yml       # déploiement simplifié
├── docker-entrypoint.sh     # init base + lancement
├── demarrer.bat             # lanceur local (Docker, sans droits admin)
├── .env.example             # modèle de variables (mot de passe, port)
├── .dockerignore
├── deploy/                  # scripts de déploiement serveur hors-ligne
│   ├── installer.bat        # installe les paquets + initialise la base
│   ├── demarrer-serveur.bat # lance l'application (port 8080)
│   ├── installer-service.bat# démarrage auto au reboot + pare-feu
│   └── DEPLOIEMENT.md       # guide d'installation serveur
├── backend/
│   ├── app/
│   │   ├── main.py          # point d'entrée FastAPI
│   │   ├── engine.py        # moteur de calcul (miroir des formules Excel)
│   │   ├── models.py        # modèles ORM
│   │   ├── schemas.py       # schémas Pydantic
│   │   ├── auth.py          # jeton d'administration
│   │   ├── seed.py          # chargement des données (idempotent)
│   │   ├── extract.py       # extraction des données depuis le .xlsm
│   │   ├── reference.py     # construction des données de référence
│   │   ├── config.py        # configuration (env / .env)
│   │   ├── database.py      # session SQLAlchemy
│   │   ├── routers/         # routes simulation / référence / auth
│   │   └── seed_data/       # JSON extraits du classeur Excel
│   ├── tests/test_engine.py # tests de validation du moteur
│   ├── requirements.txt
│   └── .env.example         # mot de passe admin (modèle)
└── frontend/
    └── src/                 # application React
```

## Prérequis

Selon le mode d'utilisation :

- **Serveur Windows hors-ligne** : aucun prérequis — le package de la Release GitHub fournit
  l'installateur Python, les paquets et le frontend compilé.
- **Local avec Docker** : Docker Desktop.
- **Développement local** : Python 3.12+ et Node.js 20+.

## Déploiement sur serveur Windows (hors-ligne)

Pour une mise en production sur un serveur Windows **sans accès Internet** (ex. `srvadmin3`),
utilisez la **Release GitHub** :

1. Depuis la page [Releases](https://github.com/MMASSON300/simulateur-paie/releases),
   téléchargez **`simulateur-paie-serveur.zip`** (package complet et autonome).
2. Copiez le zip sur le serveur puis extrayez-le.
3. Installez Python (fourni : `python-3.12.8-amd64.exe`, cochez « Add Python to PATH » et
   « Install for all users »).
4. Double-cliquez sur **`installer.bat`** (une fois) puis **`installer-service.bat`**
   (démarrage automatique au reboot + ouverture du pare-feu).
5. Les postes accèdent à **http://srvadmin3:8080** (ou `http://IP-du-serveur:8080`).

Le package contient tout le nécessaire : installateur Python, paquets hors-ligne
(`backend/wheels/`), frontend compilé (`backend/static/`) et un guide détaillé
(`DEPLOIEMENT.md`).

> Le code source vit dans ce dépôt (branche `main`) ; l'artefact déployable est publié dans
> les Releases. Pour publier une nouvelle version, régénérez le package (voir `deploy/`) puis
> créez une nouvelle Release.

## Déploiement avec Docker (local)

L'image contient à la fois le backend et le frontend compilé. Un seul conteneur suffit.

### Lanceur Windows (double-clic)

Sous Windows, double-cliquez sur **`demarrer.bat`** : il démarre l'application via Docker
(lance Docker Desktop si nécessaire) puis ouvre le navigateur sur **http://localhost/**.

Aucun droit administrateur requis.

### 1. Configurer le mot de passe

Éditez le fichier `.env` à la racine :

```env
ADMIN_PASSWORD=mon-mot-de-passe-solide
PORT=80
```

### 2. Lancer l'application

```bash
docker compose up -d --build
```

L'application est alors accessible sur **http://localhost/** (port 80).

> Le service `proxy` (HTTPS) nécessite les certificats décrits ci-dessous. Pour un usage
> local sans HTTPS, démarrer uniquement le backend : `docker compose up -d simulateur`.

### HTTPS (serveur de production)

Le `docker-compose.yml` inclut un proxy **Nginx** publié sur le port **8443** :
`https://<serveur>:8443`. Le backend n'est plus joignable que sur `127.0.0.1`.

Les certificats restent **hors du dépôt** et sont montés depuis le serveur :

```bash
# certificat public de l'APM (confiance TLS vers api.ivry.local)
mkdir -p /opt/docker/martin/simulateur-paie-secrets
cp api-ivry-local.pem /opt/docker/martin/simulateur-paie-secrets/ivry-wildcard.pem

# certificat auto-signé du proxy
mkdir -p /opt/docker/martin/simulateur-paie-secrets/tls
cd /opt/docker/martin/simulateur-paie-secrets/tls
openssl req -x509 -newkey rsa:2048 -nodes -days 825 \
  -keyout server.key -out server.crt \
  -subj "/CN=docker-apps.ivry.local" \
  -addext "subjectAltName=DNS:docker-apps.ivry.local,DNS:simulateur-paie.ivry.local"
chmod 600 server.key
```

Variables correspondantes dans `.env` : `CERT_DIR`, `TLS_DIR`, `COOKIE_SECURE=true`.

### 3. Arrêter / mettre à jour

```bash
docker compose down          # arrête et supprime le conteneur
docker compose up -d --build # reconstruit et relance
```

La base de données est conservée dans un volume Docker (`paie_data`) : les modifications
effectuées dans l'administration survivent aux redémarrages.

### Sans docker-compose

```bash
docker build -t simulateur-paie .
docker run -d \
  -p 80:8000 \
  -e ADMIN_PASSWORD=admin \
  -v simulateur-paie-data:/data \
  --name simulateur-paie \
  simulateur-paie
```

## Installation locale (développement)

### Backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m app.seed
python -m uvicorn app.main:app --reload
```

Le backend écoute sur **http://localhost:8000**.

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

Le frontend écoute sur **http://localhost:5173** et redirige `/api` vers le backend.

## Configuration

Variables d'environnement (lues depuis `backend/.env` en local, ou transmises au conteneur) :

| Variable | Défaut | Description |
|----------|--------|-------------|
| `ADMIN_PASSWORD` | `admin` | Code administrateur (déverrouille l'administration pour un compte RH) |
| `SESSION_TTL` | `3600` | Durée de validité d'une session (secondes, fixe) |
| `APM_API_URL` | `https://api.ivry.local` | API centrale APM (authentification AD) |
| `APM_API_KEY` | *(vide)* | Clé `X-API-KEY` avec les permissions `ad_auth` et `ad_read` |
| `JWT_SECRET` | *(aléatoire)* | Secret de signature des sessions ; **à définir en production** |
| `ADMIN_USERS` | *(vide)* | Identifiants AD recevant le rôle Admin à leur première connexion |
| `COOKIE_SECURE` | `false` | `true` lorsque l'application est servie en HTTPS |
| `CERT_DIR` | `./secrets` | Dossier du certificat public de l'APM (monté dans le conteneur) |
| `TLS_DIR` | `./secrets/tls` | Dossier du certificat et de la clé du proxy HTTPS |
| `DATABASE_URL` | `sqlite:///paie.db` | URL de connexion à la base de données |
| `STATIC_DIR` | `static/` | Répertoire du frontend compilé (déploiement) |

> **Important** : changez `ADMIN_PASSWORD`, définissez `JWT_SECRET`, `APM_API_KEY` et
> `ADMIN_USERS` avant toute mise en production.

## Authentification et rôles

- Connexion par **identifiant Ville + mot de passe AD** (`POST /api/v1/ad/authenticate`
  de l'API centrale APM). Le compte est créé automatiquement à la première connexion,
  **sans rôle**.
- Un compte sans rôle peut voir l'interface mais **ne peut pas saisir** de simulation
  (message « Un administrateur doit vous attribuer un rôle avant utilisation »).
- **Admin** : accès complet à l'administration, sans code.
- **RH** : consultation de l'administration après saisie du code administrateur
  (`ADMIN_PASSWORD`) ; les écritures sont refusées.
- L'attribution des rôles se fait dans **Administration → Utilisateurs** (Admin uniquement).
  Le dernier administrateur ne peut pas être retiré.
- Les identifiants listés dans `ADMIN_USERS` reçoivent le rôle Admin à leur première
  connexion (amorçage de la production).
- Session : cookie **HttpOnly**, durée **fixe d'une heure**, rôles relus à chaque requête.

## Interface d'administration

Accessible via l'onglet **Administration**. Le mot de passe est demandé **à chaque accès**.

Permet de modifier en direct :

- **Grades** — grille indiciaire (filière, cadre d'emploi, grade, échelon, indice majoré,
  catégorie), avec filtres par filière, cadre et catégorie ;
- **IFSE** — régimes indemnitaires, avec filtre par régime ;
- **SFT** — supplément familial de traitement (élément fixe et proportionnel par nombre d'enfants) ;
- **Constantes** — valeur du point, plafond SS, SMIC, montants des primes ;
- **Temps partiel** — quotités et facteurs ;
- **Transfert prime point** — montants annuels par catégorie.

Les modifications sont appliquées immédiatement à la simulation.

## API

| Méthode | Endpoint | Description | Accès |
|---------|----------|-------------|-------|
| `POST` | `/api/simuler` | Calcule un bulletin de paie | public |
| `GET`  | `/api/options` | Listes de référence pour les listes déroulantes | public |
| `GET`  | `/api/health` | Vérification de l'état | public |
| `POST` | `/api/auth/login` | Connexion AD (cookie de session) | public |
| `POST` | `/api/auth/logout` | Ferme la session | session |
| `GET`  | `/api/auth/me` | Compte connecté et rôles | session |
| `POST` | `/api/auth/admin-unlock` | Code administrateur (compte RH) | session |
| `GET/POST/PUT/DELETE` | `/api/reference/*` | Lecture : Admin ou RH déverrouillé ; écriture : Admin | session |
| `GET` | `/api/users` | Liste des comptes | Admin |
| `POST/DELETE` | `/api/users/{id}/roles` | Attribution / retrait d'un rôle | Admin |

La session repose sur un cookie **HttpOnly** (`sp_session`). Aucun jeton n'est stocké dans
le navigateur.

## Tests

### Moteur de calcul (backend)

```powershell
cd backend
python -m tests.test_engine
python -m tests.test_auth
python -m tests.test_api_auth
```

`test_engine` vérifie le moteur contre les valeurs calculées et mises en cache par Excel
(brut, net, cotisations, SFT, indemnité CSG, etc.). `test_auth` couvre les jetons et les
règles d'accès ; `test_api_auth` déroule le parcours complet (login AD simulé, rôles,
lecture/écriture, dernier administrateur).

### Frontend

```powershell
cd frontend
npm run build   # vérification TypeScript + build
npm run lint    # lint
```

## Fidélité au classeur Excel

Le moteur (`backend/app/engine.py`) est une transcription ligne à ligne des formules du
classeur `Simulateur de salaire 2026.10.xlsm`. Le VBA du classeur ne contient qu'un bouton de
réinitialisation (aucun calcul) : toute la logique est dans les formules, reproduites à
l'identique et validées par les tests.

## Mise à jour des données de référence

Les données de référence proviennent de fichiers JSON (`backend/app/seed_data/`) extraits
automatiquement du classeur Excel. **Le fichier `.xlsm` n'est pas nécessaire au fonctionnement
du site** (seules les données JSON de seed le sont) et n'est pas versionné dans ce dépôt.

Pour régénérer les données après modification du classeur Excel (fichier à fournir localement) :

```powershell
cd backend
python -m app.extract "chemin\vers\Simulateur de salaire 2026.10.xlsm"
python -m app.seed --force
```

`--force` réinitialise la base ; sans l'option, le seed est ignoré si la base est déjà remplie.
