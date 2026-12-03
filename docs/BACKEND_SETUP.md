# Turning on Zekimo's online features

Zekimo works without any of this. Visitors study as guests and their progress stays in their browser.
Follow these steps when you want **accounts, cloud sync, publishing decks and reporting**.
Budget about 30 minutes for the first time. Everything here is free to start.

---

## 1. Create the Supabase project (database + logins + image storage)

1. Go to <https://supabase.com>, sign up with GitHub, and click **New project**.
2. Name it `osmo`, choose a strong database password (save it in a password manager), and pick the **Frankfurt (eu-central-1)** region (closest to Turkey).
3. Wait about 2 minutes while it sets up.

## 2. Create the tables

1. In the left sidebar, open **SQL Editor** → **New query**.
2. Open `supabase/schema.sql` from this repo, copy **all** of it, paste it in, and click **Run**.
3. You should see "Success. No rows returned". Under **Table Editor** you'll now see `profiles`, `user_workspaces`, `community_decks` and `deck_reports`.

## 3. Connect the website to it

1. In Supabase, open **Project Settings → API**.
2. In the project folder, copy `.env.example` to a new file named `.env` and fill in:
   ```
   VITE_SUPABASE_URL=   ← "Project URL"
   VITE_SUPABASE_ANON_KEY=   ← the "anon public" key
   ```
   The anon key is meant to be public. The database rules in `schema.sql` are what keep data safe.
   **Never** put the `service_role` key in the website.
3. Run `npm install` (this adds `@supabase/supabase-js`), then `npm run dev`. A **Sign in** button now appears in the top right.

## 4. Sign-in methods

**Email links** work straight away: people type their email and click the link they receive.

1. Open **Authentication → URL Configuration**. Set **Site URL** to your live address (e.g. `https://osmo.app`) and add `http://localhost:3000` under **Redirect URLs**.
2. Supabase's built-in email sender only sends a few emails per hour, which is fine for testing. Before launch, open **Authentication → Emails → SMTP Settings** and connect a free sender such as Resend or Brevo.

**Google sign-in** (optional, but most people prefer it):

1. Go to <https://console.cloud.google.com> → create a project → **APIs & Services → OAuth consent screen** (External, app name "Zekimo").
2. Under **Credentials → Create credentials → OAuth client ID**, choose Web application. Under "Authorized redirect URIs" paste the callback URL shown in Supabase under **Authentication → Providers → Google**.
3. Paste the Google **Client ID** and **Client secret** into that same Supabase page and enable it.

## 5. Make yourself a moderator

1. Sign in once on the site so your account exists.
2. In Supabase **Table Editor → profiles**, find your row (match the id against **Authentication → Users**) and change `role` to `admin`. Do the same for your friend.

## 6. How publishing and moderation work right now

- When someone ticks **Publish to Community decks**, the deck goes into `community_decks` with status `pending`. Nobody else can see it yet.
- **To approve:** in Table Editor → `community_decks`, change `status` to `published`. To decline, set it to `rejected`.
- **Reports:** anyone signed in can report a published deck. After **3 reports** it is automatically set to `hidden` until you check it. Reasons are in the `deck_reports` table.
- If an owner edits a published deck, it goes back to `pending`, so people can't sneak changes past review.

Doing this by hand is fine for the first few hundred decks. The upgrades listed below take the work off you later.

## 7. Donations

Put your link in `.env` as `VITE_DONATE_URL=...`. Until then, the **Support** button shows "Donations open soon."

PayPal doesn't operate in Turkey, so choose a platform that can pay you some other way:
- **Patreon** pays creators outside the US by bank transfer through **Payoneer**. This is the safest choice from Turkey and supports one-off and monthly support.
- **Buy Me a Coffee** and **Ko-fi** mainly pay out through Stripe or PayPal. Check during sign-up whether Turkey is offered before you rely on them.

## 8. Going live

Deploy anywhere that runs `npm run build` and serves `dist/` (Vercel, Netlify and Cloudflare Pages are all free to start).
Add the same three `VITE_...` values in the host's **Environment variables** settings. Your `.env` file is not uploaded to GitHub, on purpose.

---

## 9. The AI deck maker (PDF / photo → flashcards)

The AI runs on Supabase (an "Edge Function"), so your Gemini key is never in the website.

1. Get a Gemini API key: <https://aistudio.google.com/apikey> → **Create API key**. Copy it.
2. In Supabase open **Edge Functions → Secrets** and add:
   - `GEMINI_API_KEY` = the key you copied
   - `GEMINI_MODEL` = optional. Leave it out to use `gemini-flash-latest`; set a specific model name to lock it.
3. Open **Edge Functions → Deploy a new function → Via Editor**. Name it exactly `make-deck`.
   Delete the sample code, paste all of `supabase/functions/make-deck/index.ts` from this repo, and click **Deploy**.
   (If you prefer the command line: `npx supabase functions deploy make-deck` from the project folder.)
4. Leave **"Verify JWT"** on. The function also checks the person is signed in.
5. Test it: sign in on the site → Decks → New deck → Write my own cards → **Make with AI** → choose a PDF → Make cards.

**Limits:** free accounts get **3 AI decks a month**, Premium **50**. Change the numbers in the `ai_quota()` function in `schema.sql` and run that part again.
**Costs:** you pay Google per use. Watch it under Google AI Studio → Usage. A typical deck costs a few cents.
**Premium by hand (until payments exist):** Table Editor → `profiles` → set `plan` to `premium` (and optionally `premium_until`).

## 10. After the first setup: running the newer parts

`schema.sql` now has a **Part 2** (ratings, add counts, card pictures, feedback, usage numbers, AI limits, plans, account deletion).
Paste the whole file into the SQL Editor and **Run** again. It's safe to re-run; it only adds what's missing.

## 11. What's in the app now

| Feature | Where |
|---|---|
| Sign in with Google or an email link | Settings → Account |
| Delete account (required by the app stores) | Settings → Account → Delete account |
| Sync progress between devices | automatic after sign-in |
| Publish a deck (with a "these are my cards" confirmation) | Decks → ✈ on your deck |
| Search community decks, sort by rating / most added / new | Community |
| Rate a deck 1–5 stars with a short review | Decks → ☆ on a deck you added from the community |
| Report a deck (wrong answers, copyright, spam, offensive) | Community → Report |
| Moderation queue, reported decks, feedback inbox, usage numbers | Settings → Moderation (only for `moderator`/`admin` roles) |
| AI deck maker (PDF, photos, or notes → cards with 3 wrong answers each) | Decks → New deck → Make with AI, or Home → + → Make a deck with AI |
| Anki import (.apkg, with pictures and cloze cards; stays on the device) | Decks → New deck → Import from Quizlet / Anki |
| Install on a phone (works offline) | Settings → Put Zekimo on your phone |
| Send feedback | Settings → Send feedback |
| Privacy policy and terms | `/privacy.html`, `/terms.html` (drafts: have a lawyer check them) |

**Usage numbers** count devices, not people, using a random id. "Came back after a week" is the share of devices first seen 8–14 days ago that opened Zekimo again 7+ days later. That's the number that tells you whether Zekimo is working.

## Still to do

| Idea | How it would work |
|---|---|
| **Payments** | Web: Paddle or Lemon Squeezy checkout; a webhook (another Edge Function) sets `profiles.plan = 'premium'`. Phone apps: Apple/Google in-app purchase via RevenueCat, same webhook idea. |
| **App Store / Play Store apps** | Wrap the site with Capacitor. Add Sign in with Apple (Apple requires it when Google sign-in is offered). |
| **Daily reminders** | Web push needs a small server job that sends a notification each day; phone apps can schedule local notifications. |
| **Card pictures across devices** | Pictures in your own (unpublished) decks are saved only on the device; sync uploads them only when a deck is published. |
| **Community review** | Trusted users vote on pending decks; 3 approvals publish automatically. |
| **Automatic screening** | An Edge Function checks new decks with a moderation API before a human looks. |
