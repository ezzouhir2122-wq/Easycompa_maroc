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

## Déploiement PostgreSQL (Supabase + Vercel)
Le schéma PostgreSQL est dérivé automatiquement du schéma de développement (`scripts/pg-schema.mjs`).
1. Dans Supabase (Project Settings > Database), copier l'URL de connexion **directe**. Ajouter `?schema=easycompta` pour isoler les tables dans leur propre schéma.
2. En local, avec cette URL dans la variable d'environnement `DATABASE_URL` (pas dans un fichier versionné) :
   ```
   npm run db:pg:push     # crée les tables
   npm run db:pg:seed     # données de démonstration fictives
   npx prisma generate    # remet le client SQLite pour le développement local
   ```
3. Dans Vercel, définir `DATABASE_URL` (URL du pooler « Transaction », port 6543, avec `?pgbouncer=true&schema=easycompta`) et `SESSION_SECRET` (>= 32 caractères aléatoires), puis redéployer. `npm run build` détecte l'URL postgres et génère le bon client.
