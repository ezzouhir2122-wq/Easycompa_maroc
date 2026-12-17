# EasyCompta Maroc — Powered by EasyDigia

Comprendre • Comptabiliser • Maîtriser. Application pédagogique de comptabilité marocaine (CGNC).

## Lancement
```
npm install
cp .env.example .env      # puis renseigner SESSION_SECRET
npm run db:reset          # schéma + données de démonstration (fictives)
npm run dev               # http://localhost:3000
npm test                  # tests moteur + grand livre
```
## Notes
- SQLite en développement ; pour PostgreSQL, changer le provider dans `prisma/schema.prisma` et `DATABASE_URL`.
- L'IA est facultative (`ANTHROPIC_API_KEY` + `AI_ALLOW_DATA_SHARING=true`). Sans elle, le moteur déterministe fonctionne.
- Sauvegarde : copier `prisma/dev.db` (SQLite) ou `pg_dump` (PostgreSQL) ; restauration par remplacement du fichier / `pg_restore`.
- Outil pédagogique : toute écriture sensible est à valider par un comptable.
