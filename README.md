# ehealth_project_pfa2

Plateforme **E-Health sur blockchain** — projet de fin d'études (PFA2).

Un dossier patient distribué et vérifiable, adossé à une blockchain Ethereum, avec un
backend Node.js/Express, une base SQLite, et des tableaux de bord dédiés par acteur.

## Stack

- **Serveur** — Node.js, Express, `sqlite3`
- **Blockchain** — `web3` (Ethereum)
- **Auth** — `jsonwebtoken` (JWT), `bcryptjs`
- **Sécurité** — `cors`, `express-rate-limit`, `dotenv`
- **Client** — HTML/CSS/JS statique (aucun framework de build)

## Démarrage

```bash
npm install
npm run dev     # nodemon, avec rechargement
# ou
npm start
```

Serveur : `server/server.js` (configurable dans `server/config`).

## Structure

```
client/   pages de connexion et tableaux de bord par rôle
server/
  config/        configuration
  database/      schéma et accès SQLite
  middleware/    auth, contrôle d'accès
  routes/        API REST
  utils/         helpers
```

## Rôles / tableaux de bord

| Page | Rôle |
| --- | --- |
| `login.html` | Authentification |
| `patient-dashboard.html` | Patient |
| `doctor-dashboard.html` | Médecin |
| `hospital-dashboard.html` | Établissement hospitalier |
| `family-dashboard.html` | Famille |
| `insurance-dashboard.html` | Assurance |
| `legal-dashboard.html` | Autorité judiciaire |
| `researcher-dashboard.html` | Chercheur |
| `tech-dashboard.html` | Équipe technique / blockchain |

## Base de données

Deux fichiers SQLite sont présents : `ehealth.db` et `database.db`.

## Auteur

Anwar Ben Brahim — [GitHub](https://github.com/anouar-coder)
