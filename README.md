# IQ Create website

React + Vite + TypeScript site for IQ Create, the PromptIQ studio that turns client scripts into finished AI-produced films.

Clients create an account, send a script (or an idea), see an instant estimate in naira (with approximate £ and $), get a confirmed quote from the team, pay in full with Paystack, and download the finished film from their dashboard.

## Pages

| Path | What it is |
| --- | --- |
| `/` | Simple home page: how it works, pricing calculator, samples (when added), what to expect, FAQ |
| `/pricing` | Price examples, calculator, monthly plans (hidden until switched on) |
| `/signup`, `/signin`, `/reset-password` | Client accounts (email + password, or Google) |
| `/dashboard` | The client's projects and their status |
| `/dashboard/new` | Script request form with live estimate |
| `/dashboard/projects/:id` | Quote, Approve and pay, finished files to download |
| `/admin` | Team only: requests, quote editor, film upload, prices, plan discounts, samples |
| `/services`, `/work`, `/privacy`, `/terms` | Secondary pages, linked from the footer |

## Pricing

All prices live in one database row, `iq_create_settings`, edited in **/admin → Prices and samples**. `src/settings.ts` holds the formula (`calculateQuote`) used by the website and the admin quote editor, plus fallback defaults.

- ₦50,000 per 15 minutes of total video from the client's script, however many separate videos.
- Part blocks: per minute after the first block (default) or rounded up to whole blocks.
- Script writing from an idea: placeholder ₦25,000 per 15 minutes (empty = quoted after review).
- Delivery: placeholder 3 days + 5 days per 15 minutes.
- Monthly plans: minutes per month × months with a discount table (placeholders, hidden until `plans_enabled`).
- £ and $ figures use the approximate rates in settings; clients are always charged in naira.

## Set up a new Supabase project

1. Create a Supabase project for IQ Create (not the Meckury AI one; the site refuses to connect to that).
2. In the SQL editor, run `supabase/migrations/202612210001_iq_create_client_projects.sql`. It creates every table, security rule and the two private storage buckets, and can be run again safely.
   (The two older 202611 files are from the previous inquiry-form site and are not needed in a new project.)
3. Sign up on the site with the team's account, then add it as an admin in the SQL editor:
   `insert into public.iq_create_admins (user_id) select id from auth.users where email = 'you@example.com';`
4. Auth → URL configuration: set the Site URL to `https://create.promptiq.com.ng` and add redirect URLs for `https://create.promptiq.com.ng/**` and the Vercel preview domain (`https://*-numauser1s-projects.vercel.app/**`). Enable Google under Auth → Providers if you want Google sign-in.
5. Storage → Settings: raise the upload size limit if you want to upload large films directly (otherwise paste a download link in /admin).
6. Vercel → Project → Environment Variables: set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the new project's URL and publishable key, then redeploy.

## Paystack (test mode)

The Edge Function `supabase/functions/iq-create-paystack` starts payments, verifies them and handles the webhook. The amount always comes from the saved quote.

```bash
supabase link --project-ref YOUR-PROJECT-REF
supabase secrets set IQ_CREATE_PAYSTACK_SECRET_KEY=sk_test_xxx
supabase secrets set IQ_CREATE_ALLOWED_ORIGINS=https://create.promptiq.com.ng,http://localhost:5173
supabase functions deploy iq-create-paystack --no-verify-jwt
```

In the Paystack dashboard, set the webhook URL to `https://YOUR-PROJECT-REF.supabase.co/functions/v1/iq-create-paystack`. To accept cards issued outside Nigeria, turn on international payments in Paystack (Settings → Preferences). Switch to a `sk_live_` key only when you are ready to take real payments.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in the new project's URL and publishable key
npm run dev
```
