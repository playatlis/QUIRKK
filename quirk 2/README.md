# QUIRK – setup
1. Create a Supabase project. Auth → Providers → enable **Anonymous sign-ins** (guest play).
2. SQL editor: run `supabase/migrations/001_schema.sql`, then `supabase/seed.sql`.
3. `cp .env.example .env.local`, fill in URL + anon key. `npm i && npm run dev`.
4. Deploy: push to GitHub, import in Vercel, add the same two env vars.
5. (Recommended) enable pg_cron and run the schedule line at the bottom of the migration.
Questions marked `approved` are served oldest-first (or by `scheduled_for`). Add more via SQL until the admin UI exists.

## Part 2
- After 001 and seed, also run `supabase/migrations/002_features.sql` (it also closes a hole in 001: it removes the policy that let players edit their own profile row).
- Make yourself admin: sign up at /login, then in the SQL editor: `update profiles set is_admin=true where username='YOUR_NAME';` and open /admin.
- Guests who sign up keep their progress (anonymous account is upgraded in place).

## Part 3 – automatic question generation
- Run `supabase/migrations/003_ai.sql`. Add to Vercel env: `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `CRON_SECRET` (and optionally `ANTHROPIC_MODEL`).
- `vercel.json` runs `/api/cron` at 00:05 UTC daily. It (1) makes sure today's challenge exists, (2) tops the approved bank up to 60 questions.
- No manual approval: each AI question is auto-published only if it passes duplicate, answer-leak, blind-solve and fact-check audit checks. Failures are saved as `draft` with the reasons in `verify_notes`, visible in /admin.
- First run: seed gives 10 questions, so trigger it once by hand: `curl -H "Authorization: Bearer $CRON_SECRET" https://YOUR-SITE/api/cron` (repeat until approvedAfter reaches 60).

## Part 4
- Run `supabase/migrations/004_home.sql`. Set `NEXT_PUBLIC_SITE_URL` in Vercel (used for share links, sitemap, OG tags).
- Supabase dashboard → Authentication → Rate Limits: keep anonymous sign-ins and sign-ups limited per IP (defaults are fine; consider enabling CAPTCHA for sign-ups).
- Home is `/`, the game is `/play`.
