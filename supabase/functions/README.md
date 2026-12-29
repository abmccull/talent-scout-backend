# Talent Scout Edge Functions

Deno Edge Functions for the Talent Scout game.

## Functions

| Directory    | Status                                    |
| ------------ | ----------------------------------------- |
| `auth`       | Implemented                               |
| `saves`      | Implemented                               |
| `players`    | Implemented                               |
| `scouts`     | Implemented                               |
| `matches`    | Implemented                               |
| `simulation` | Not implemented                           |
| `_shared`    | Shared helpers, not a deployable function |

## Local development

1. Install Deno 2.x and the Supabase CLI
2. Provide `SUPABASE_URL` and `SUPABASE_ANON_KEY` (or `SUPABASE_PUBLISHABLE_KEYS`)
3. Serve with `supabase functions serve`
4. Deploy only after review: `supabase functions deploy <function-name>`

Do not deploy from this health-pass branch until Alec reviews.

## Authentication

Protected functions require:

```http
Authorization: Bearer <user jwt>
```

The function creates a Supabase client with the anon/publishable key and the caller JWT. It does not
use the service-role key.

## Responses

Errors:

```json
{
  "error": {
    "message": "Error message",
    "code": "ERROR_CODE"
  }
}
```

Success:

```json
{
  "data": {},
  "status": 200
}
```

See the root `README.md` for routes, status codes, and payload limits.
