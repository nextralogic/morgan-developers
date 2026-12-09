# TODO

Open items from the code audit on 2026-10-03 and the security review on 2026-10-08.

## In progress

- [ ] **Roll out sold listings (added 2026-12-09).** Sold listings now stay in the public listing with a Sold ribbon, after the ones for sale, and keep their own page. Until both steps are done, visitors can't see sold listings anywhere, initial list or filters.
  1. Apply `supabase/migrations/20261209120000_show_sold_listings.sql`: `supabase db push` while signed in to the account that owns this project, then `npm run db:snapshot` and commit the snapshot. The Supabase CLI on this machine was signed in to a different account on 2026-12-09, so it got HTTP 403. If you paste the SQL into the SQL Editor instead, then run `supabase migration repair --status applied 20261209120000`.
  2. Push the site so Netlify deploys it. The live code asks only for published listings.
  3. Check: mark a listing Sold in the admin; it shows after the listings for sale, with the ribbon, at /properties and in filtered results; its page loads; it is in /sitemap.xml.
  - On 2026-12-09 around 16:05 the public API suddenly returned no listings at all (it showed 10 at 13:55), and the live /properties page said nothing was listed. That is what the current rule does if the listings were marked Sold. Step 1 brings them back for the new code; confirm with `select status, is_deleted, count(*) from public.properties group by 1, 2`.
- [ ] **Netlify deploys are paused until 1 November 2026.** The free plan gives 300 credits a month and each production deploy costs 15, so 20 deploys a month. October's were used up on 2026-10-08. The site stays online on separate operational credits (29.6 of 30 left that day; traffic had used under 3 all month). Until then no site change goes live, including the enforced CSP and the Turnstile site key. Supabase changes (migrations, edge functions, secrets) are unaffected.
  - Since 2026-10-08, `netlify.toml` skips the build when a push changes only docs, the TODO or `supabase/`. Still batch site changes into as few pushes as possible.
  - In November, push once and check that the deploy publishes.
- [ ] **Email an alert for every new lead.** `supabase/functions/submit-lead` only logs each enquiry until Resend is set up, so new leads appear only in the admin dashboard. Decided 2026-10-07: send the alerts through Resend's free plan. Waiting on the Resend account. Then set the `RESEND_API_KEY`, `FROM_EMAIL` and `ADMIN_EMAIL` secrets; as of 2026-10-08 none of them is set.

## Housekeeping

- [ ] **Delete the old Sydney project (`ihvhkdfeicfemjurtham`) around 2026-10-17.** It is no longer needed: on 2026-10-03 a full comparison found Mumbai identical to it. Afterwards, remove Sydney's redirect URI and authorised domain from the Google Cloud OAuth client.
- [ ] **After every schema change, refresh the snapshot.** Apply the migration with `supabase db push`, then run `npm run db:snapshot` and commit `supabase/schema_snapshot.sql`. The script needs `pg_dump` 17 or newer (`brew install libpq`). Never edit the snapshot by hand.

## Security (from the 2026-10-08 review)

- [ ] **Roll out the enquiry-form CAPTCHA, in this order.** Enquiries now go through the `submit-lead` edge function, which checks a Cloudflare Turnstile token before saving. Until both keys are set, it runs without the check.
  1. ~~`supabase functions deploy submit-lead`.~~ Done 2026-10-08.
  2. ~~Push the site so the form calls `submit-lead`, and wait for Netlify to finish.~~ Done 2026-10-08.
  3. ~~`supabase db push` (`20261008150000_leads_only_through_submit_lead.sql`), then `npm run db:snapshot`.~~ Done 2026-10-08. A direct insert with the public key is now refused.
  4. ~~`supabase functions delete lead-notification`.~~ Done 2026-10-08.
  5. In Cloudflare, add a Turnstile widget for `morgandevelopers.com`. Set `VITE_TURNSTILE_SITE_KEY` in Netlify's environment and redeploy.
  6. Only then set the secret: `supabase secrets set TURNSTILE_SECRET_KEY=...`. Once it's set, enquiries without a valid token are refused. Don't set it while Netlify deploys are paused: without the site key deployed, the form sends no token and every enquiry would be refused.
  7. ~~Add Cloudflare Turnstile to the privacy policy (`src/lib/privacy-policy.ts`).~~ Done 2026-10-08, along with Resend.
- [ ] **Send one test lead after Resend is set up** and confirm exactly one email arrives.
- [ ] **Review the Supabase Auth settings** (dashboard → Authentication). The CLI can't read them, so they weren't part of the review.
  1. ~~Email provider: "Confirm email" is on, so nobody can sign up with someone else's address.~~ Checked 2026-10-08 through the public `/auth/v1/settings` endpoint: confirmation is required.
  2. ~~URL Configuration: the Site URL is `https://morgandevelopers.com`, and Redirect URLs list only our own domains, without broad wildcards.~~ Done 2026-10-08: `http://localhost:8080` removed; only `https://morgandevelopers.com` and `https://morgandevelopers.netlify.app` remain. Checked from outside: sign-in no longer returns to localhost.
  3. ~~Minimum password length: set it to 8.~~ Done 2026-10-08, matching the forms. "Secure password change" was also turned on (a password change needs a sign-in from the last 24 hours; the reset link counts).
  4. Rate limits for sign-ups and emails are on (the default).
  5. Run the Security Advisor (Database → Advisors) once. On 2026-10-08 the same checks run by hand found nothing: every table has RLS, every function has a fixed `search_path`, and no write policy is always true.
- [ ] **Limit view counting per visitor IP.** `log_property_view` counts any published listing, so anyone can inflate a view count by sending a new session ID with each request. A per-IP limit needs the real client IP from PostgREST's `request.headers`. Verify which header Supabase sets before relying on it, because `x-forwarded-for` can be spoofed by the client.
- [ ] **Plan the major-version upgrades `npm audit fix` couldn't make.**
  - Tailwind 4 (`braces`/`micromatch` advisories, build-time only).
  - React Router 7 (backslash open redirect; not reachable while every link target is fixed or slugified).
  - Vitest 4 (`tinypool`, test runs only) and Vite 8 (`esbuild` dev server, `npm run dev` only).
- [x] **Roll out the second review's fixes, in this order.**
  1. ~~`supabase db push` (`20261008160000_second_security_review_fixes.sql`), then `npm run db:snapshot`.~~ Done 2026-10-08, after a dry run against live (25 checks, rolled back).
  2. ~~Push the site (the uploader now always makes file names the database accepts; the listing form gets length limits).~~ Done 2026-10-08, confirmed live.
  3. ~~`supabase functions delete sitemap`.~~ Done 2026-10-08. The old endpoint returns 404; `/sitemap.xml` on Netlify still lists every live listing.
- [x] **Roll out the photo visibility fix:** `supabase db push` (`20261008170000_hide_unpublished_listing_photos.sql`), then `npm run db:snapshot`. Done 2026-10-08. Checked live: a visitor's bucket listing is empty, only live listings' photo rows are readable, and photo links still load.
- [ ] **Turn on the Content-Security-Policy.** Enforced in `netlify.toml` (`2251f56`) after a report-only pass with no violations: ten public and account pages, the four admin tabs, My Properties, and uploading, saving and deleting a test draft. Netlify skipped that deploy (see "Netlify deploys are paused"), so the live site still sends the report-only version. Confirm the enforced header after the first deploy in November. If the Supabase project moves, update its host in `netlify.toml` too.
- [ ] **Delete the two old Supabase projects; both are still online.** Their public keys are in this public repo's history, and they still have the rules from before the 2026-10-08 fixes. No personal data is readable without signing in, and neither can send email.
  - Sydney (`ihvhkdfeicfemjurtham`, in this account): see Housekeeping. It holds a copy of the leads, so consider deleting it before 2026-10-17.
  - `xmcuearcjhezwdhizfys`: not in this Supabase account (likely the original Lovable project). Delete it wherever it lives.
- [ ] **Run a full Claude Security scan once Dynamic workflows are available** (`/config`). The 2026-10-08 review was done by hand, without its independent verification panel.

## Done

- [x] **Fixed the security review findings** (2026-10-08). Migrations `20261008120000`, `20261008130000` and `20261008140000` are live.
  - A lead sends at most one notification email (`leads.notified_at`), and public lead submissions can't preset status, notes or handler.
  - Lead fields have length limits (name 200, email 254, phone 40, budget 100, contact time 50, message 5000), enforced by the database and the enquiry form.
  - Owners can change photos and amenities only while a listing is a draft.
  - `property_public_id` can't be set ahead of the sequence or changed, so drafts can't block new listings.
  - `log_property_view` counts only published listings and takes the viewer from `auth.uid()`. `property_views` can't be written directly.
  - Uploads are capped at 1 MB per file and 50 MB per non-admin user.
  - `has_role` answers only for the signed-in caller.
  - Only moderators and admins can write `audit_logs`.
  - `netlify.toml` sends anti-framing, `nosniff` and `Referrer-Policy` headers. Confirmed on the live homepage, which passes through the SEO edge function.
  - `npm audit fix` moved React Router to 6.30.6.
- [x] **Fixed the second security review's findings** (2026-10-08, migration `20261008160000`; rollout steps above).
  - Owners can't delete, overwrite or re-upload the photo or thumbnail files of a listing that is no longer an active draft, and can only save photos stored in this project's bucket. Before, they could swap the pictures on an approved listing without review.
  - The database sets `created_at` and `view_count` itself, so owners can't push a listing to the top of the latest or most-viewed lists.
  - Size limits against filling the free 500 MB database: listing title 200 and description 10,000 characters, bounded prices and areas, profile fields, 50 drafts per owner, 100 photo rows per listing, 500 files per user. Only admins can add locations.
- [x] **Limited enquiries while the form has no CAPTCHA** (2026-10-08). `submit-lead` accepts at most 3 enquiries per email address per day (case-insensitive), and 20 an hour and 100 a day in total. Tested live: the fourth enquiry from one address got HTTP 429. The test enquiries were deleted. A flood can still block real enquiries for up to a day until Turnstile is on, but it can no longer fill the database.
- [x] **Hid photos of listings that aren't live** (2026-10-08, migration `20261008170000`). Visitors could list every file in the photo bucket and read the photo rows of drafts and archived listings. Now a photo row is visible only with its listing, and only owners (own folder) and admins can list files. Photo links still work.
- [x] **Photo files are removed when a photo or listing is deleted** (2026-10-08, commit `1c2916c`). The 26 orphaned files were deleted, and both paths were tested live. Photos uploaded on a form that is never saved are not cleaned up.
- [x] **Regenerated `supabase/schema_snapshot.sql` from the live database** (2026-10-03).
  - The old hand-written file was 298 items out of date. A database built from it could not delete properties, because the foreign keys lacked `ON DELETE CASCADE`.
  - The new file is generated by `npm run db:snapshot` (`supabase/schema-snapshot.sh`).
  - It was checked by restoring it into an empty Postgres and comparing every table, column, constraint, index, function, trigger, policy, grant and the Storage bucket with live. It matches exactly.
- [x] **Restored the `ensure_rls` event trigger on the live database** (2026-10-03).
  - It turns on row level security for every new table in `public`. The Sydney → Mumbai move had dropped it.
  - It was brought back by migration `20261003120000_restore_ensure_rls_event_trigger.sql`.
  - Mumbai now matches the original Sydney database with zero differences, and the 22 migrations alone rebuild it exactly.
- [x] **Deployed the updated `lead-notification` function** (2026-10-03).
  - It now returns only `{ ok: true }` instead of the enquirer's details.
  - Checked on 2026-10-07: the live source matches the repo, and calls without a login token are still rejected.
- [x] **Removed the broken Messenger share button** (2026-10-07). Facebook's send dialog needs an app ID, which the site doesn't have. The share bar keeps Facebook, WhatsApp, Viber and copy link.
- [x] **Deleted the stale `bun.lockb`** (2026-10-07).
  - It had not changed since the first commit, and its presence could make Netlify install with Bun.
  - Installs now come only from `package-lock.json`, which matches `package.json`.
- [x] **Pointed `.env` at the Mumbai project** (`gksaovhgxlxvogxsejkj`).
  - It is still tracked in git despite `.gitignore`. It holds only public `VITE_` values.
  - Untrack it (`git rm --cached .env`) only after the same values are set as Netlify environment variables, because the build reads them.
