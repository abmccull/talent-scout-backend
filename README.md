# Talent Scout backend

Supabase backend for the Talent Scout football-scouting game. This repository holds the Postgres
schema and the Deno Edge Functions that handle auth, cloud saves, and generated players, scouts, and
matches.

This is a prototype backend. Schema changes in this repo have **not** been applied to any hosted
database by this health pass.

## What lives here

| Path                         | Purpose                                                       |
| ---------------------------- | ------------------------------------------------------------- |
| `schema/00_init.sql`         | Local/dev schema: tables, indexes, RLS, signup trigger        |
| `supabase/functions/auth`    | Signup, signin, signout, current user, password-reset request |
| `supabase/functions/saves`   | List, create, update, get, and delete cloud saves             |
| `supabase/functions/players` | Generate a player and list the caller's generated players     |
| `supabase/functions/scouts`  | Generate a scout and list the caller's generated scouts       |
| `supabase/functions/matches` | Generate a match and list the caller's generated matches      |
| `supabase/functions/_shared` | CORS, validation, auth, HTTP helpers                          |
| `tests/`                     | Deno unit and handler tests with an in-memory fake client     |
| `docs/AUDIT-2026-12.md`      | December 2026 health-pass findings                            |

`simulation` is still unimplemented. See the audit for remaining gaps.

## Prerequisites

- [Deno](https://docs.deno.com/) 2.x
- Optional: [Supabase CLI](https://supabase.com/docs/guides/cli) for local function serving
- Optional: a Supabase project if you intend to run functions against a real backend

Do not put service-role keys in client apps. These functions use the anon/publishable key plus the
caller's JWT so Row Level Security stays in force.

## Setup

```bash
git clone https://github.com/abmccull/talent-scout-backend.git
cd talent-scout-backend
deno install
cp .env.example .env
```

Fill `.env` with **your** project URL and anon/publishable key. Never commit `.env`.

Environment variables:

| Name                        | Required                             | Notes                                 |
| --------------------------- | ------------------------------------ | ------------------------------------- |
| `SUPABASE_URL`              | Yes                                  | Project URL                           |
| `SUPABASE_ANON_KEY`         | Yes, unless publishable keys are set | Anon or publishable key               |
| `SUPABASE_PUBLISHABLE_KEYS` | Alternative                          | JSON map; the `default` entry is used |

Hosted Edge Functions receive these from the platform. Local `supabase functions serve` reads them
from the CLI environment.

## Common commands

```bash
deno task lint       # deno lint + format check
deno task check      # typecheck functions and tests
deno task test       # unit and handler tests
deno task ci         # lint, typecheck, and test
```

GitHub Actions runs the same install / lint / typecheck / test sequence on pushes to `main` and on
pull requests.

## Local schema (do not run against production)

`schema/00_init.sql` is written for a **fresh local** database that already has Supabase
`auth.users`. Applying it to a hosted project is a migration and needs a human review.

The schema:

- Enables RLS on every public table
- Restricts profiles, saves, settings, and generated rows to the owner
- Lets authenticated users read templates
- Creates a profile and default settings row when `auth.users` gets a new user
- Does **not** set a JWT secret (the old placeholder `ALTER DATABASE ... jwt_secret` line was
  removed)

## Calling the functions

Base URL shape:

```text
https://YOUR_PROJECT_REF.supabase.co/functions/v1/<function>/<action>
```

Most routes need:

```http
Authorization: Bearer <user jwt>
apikey: <anon or publishable key>
```

`GET /<function>` or `GET /<function>/health` returns a health payload and does not require a user
JWT.

Successful responses:

```json
{ "data": {}, "status": 200 }
```

Errors:

```json
{ "error": { "message": "Human readable message", "code": "ERROR_CODE" } }
```

HTTP status now follows the error code (`401` unauthorized, `404` missing route or save, `405` wrong
method, `413` oversized body, `500` server failure). Older clients that treated every failure as
`400` need to accept this.

### Auth

| Action           | Method | Auth    | Body                                                                  |
| ---------------- | ------ | ------- | --------------------------------------------------------------------- |
| `signup`         | POST   | No      | `email`, `password` (8-128 chars), optional `username`, `displayName` |
| `signin`         | POST   | No      | `email`, `password`                                                   |
| `signout`        | POST   | Session | none                                                                  |
| `user`           | GET    | Session | none                                                                  |
| `reset-password` | POST   | No      | `email`                                                               |

Password reset asks Supabase Auth to send mail. Do not call that route from automated tests or
health checks.

### Saves

| Action   | Method       | Body / query                                                |
| -------- | ------------ | ----------------------------------------------------------- |
| `list`   | GET          | none                                                        |
| `create` | POST         | `name`, `version`, `gameData` object, optional `isAutoSave` |
| `get`    | GET          | `id` UUID                                                   |
| `update` | PUT or PATCH | `id`, optional `name`, `version`, `gameData`                |
| `delete` | DELETE       | `id` UUID                                                   |

Save JSON bodies are capped at 1 MiB. One auto-save per user is enforced in the schema with a
partial unique index.

### Players, scouts, matches

| Function  | Action          | Method | Notes                                                       |
| --------- | --------------- | ------ | ----------------------------------------------------------- |
| `players` | `generate`      | POST   | `regionId`, optional `scoutSkills` (values clamped to 0-10) |
| `players` | `getByRegion`   | GET    | `regionId`, optional `limit` 1-50                           |
| `players` | `getByPosition` | GET    | `position`, optional `limit` 1-50                           |
| `scouts`  | `generate`      | POST   | optional `nationality`                                      |
| `scouts`  | `list`          | GET    | optional `limit` 1-50                                       |
| `matches` | `generate`      | POST   | `regionId`, optional `week` 1-38                            |
| `matches` | `list`          | GET    | optional `regionId`, `limit` 1-50                           |

Supported `regionId` / nationality values: `england`, `spain`, `germany`, `italy`, `france`,
`brazil`, `argentina`.

Scout salaries and match talent/action-point ranges are **placeholders** taken from schema comments,
not live market or competition data. Match team names are fictional placeholders.

Generated rows are stored with the caller's `user_id`. Listing endpoints return only that user's
rows.

## Project conventions

- Edge Functions export `default { fetch }`
- Shared code lives in `supabase/functions/_shared` and is imported by relative path
- External packages use pinned `npm:` specifiers (`@supabase/supabase-js@2.121.0`)
- Core generation logic is pure and RNG-injectable so tests can be deterministic

## What this repo does not do

- It does not deploy functions or apply migrations
- It does not include the game client
- It does not implement match simulation
- It does not ship seed data for templates

## License

No license file is present. Ask the repository owner before redistributing.
