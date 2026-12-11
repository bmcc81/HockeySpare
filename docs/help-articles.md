# Help articles

All help text lives in one file: `apps/api/src/ai/help-seed.ts`. Each article has a slug, a category and an English and a French version. The test in `help-seed.spec.ts` fails if a language is missing or the French is a copy of the English.

Where it is used:

- **Help page** (`/help`): reads `GET /api/ai/help/articles?lang=en|fr`. Public, served from the code, no database. Open one article with `/help?article=<slug>`.
- **Help AI** (`/help-ai`): answers from the same articles. The question carries the site language, and the answer is given in it.

## Adding or changing an article

1. Edit `help-seed.ts`. Keep slugs stable: the old English slugs are the database row keys. Write only what the app really does and use the button names shown on screen.
2. Add a French version in the same entry.
3. After the deploy, run `POST /api/ai/help/seed` once so the Help AI picks up the new text. The Help page needs nothing. The seed needs an admin login: sign in with `POST /api/auth/login`, then send the returned token as `Authorization: Bearer <token>`. A request without it gets 401, and a non-admin account gets 403.

French rows are stored in the `HelpArticle` table with the slug `<slug>:fr`, so no migration is needed.
