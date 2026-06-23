# Supabase

Database migrations for Hillwise. These are **not yet applied to a cloud project** —
they define the baseline schema, ready to push once a Supabase project exists.

## Migrations

- `migrations/0001_init_profiles.sql` — `profiles` table (1:1 with `auth.users`),
  RLS policies, `updated_at` trigger, and an auto-create-profile-on-signup trigger.
- `migrations/0002_routes.sql` — `saved_routes` table (owner-only RLS) plus
  `profiles.default_vehicle`.

## Applying them

**Option A — Supabase CLI (recommended):**

```bash
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

**Option B — paste into the SQL editor** in the Supabase dashboard.

## After applying

1. Copy the project URL + anon/publishable key into `.env` (see `../.env.example`).
2. Regenerate the typed client:
   ```bash
   npx supabase gen types typescript --linked > ../src/lib/database.types.ts
   ```
3. Run the Supabase security advisors and resolve any findings before going live.
