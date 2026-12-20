# SafeSpend: launch checklist

SafeSpend runs on free tiers: Vercel Hobby (hosting), Neon Free (database), Stripe (no monthly fee, only a cut per sale). No card is needed for Vercel or Neon.

## 1. Database (Neon, free)

1. Sign up at neon.tech with GitHub and create a project named `safespend`.
2. Copy the pooled connection string into `DATABASE_URL` and the direct one into `DATABASE_URL_UNPOOLED`.

## 2. Stripe (free until you sell)

1. Create a Stripe account and stay in Test mode until everything works.
2. Products → Add product "SafeSpend Pro" with a recurring price of $9/month (optionally a yearly price too).
3. Copy the price IDs into `STRIPE_PRO_MONTHLY_PRICE_ID` (and `STRIPE_PRO_YEARLY_PRICE_ID`).
4. Developers → API keys: copy the secret key into `STRIPE_SECRET_KEY`.
5. After the first deploy, Developers → Webhooks → add `https://YOUR-DOMAIN/api/auth/stripe/webhook`, then copy its signing secret into `STRIPE_WEBHOOK_SECRET`.
6. Leave the Business price IDs empty. The Business plan stays hidden.

## 3. Deploy (Vercel Hobby, free)

1. vercel.com → sign in with GitHub → Add New Project → pick `safespend`.
2. Add the variables from `.env.example`:
   - `DATABASE_URL`, `DATABASE_URL_UNPOOLED`
   - `BETTER_AUTH_SECRET`: any random 32+ character string
   - `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL`: your Vercel URL, such as `https://safespend.vercel.app`
   - the Stripe variables above
   - Google sign-in variables are optional
3. Deploy, then create the database tables once from a terminal or Codespace (press `.` then open a terminal): `pnpm install && pnpm db:migrate`.

## How SafeSpend handles data

- Cash-flow numbers and the Safe-to-Buy queue are saved in the user's browser (localStorage). They never reach the server.
- Bank CSV files are parsed in the browser and never uploaded.
- The Stripe sync route (`app/api/stripe-sync/route.ts`) accepts only restricted `rk_` keys, needs an active Pro plan, uses the key for two read-only calls and never stores or logs it.
- SafeSpend is a planning tool, not financial or tax advice. Keep that line on the landing page.

## Files changed from the starter

- `lib/safespend/engine.ts`: 90-day projection, verdicts, CSV parser
- `components/dashboard/safespend-simulator.tsx`: the dashboard app
- `app/(app)/dashboard/page.tsx`: shows the simulator and passes the Pro status
- `app/api/stripe-sync/route.ts`: read-only Stripe sync (Pro)
- `components/marketing/safespend-landing.tsx`, `app/(marketing)/page.tsx`: landing page
- `components/marketing/pricing/data.ts`: Free and $9 Pro plans
- `config/site.ts`, `config/features.ts`, `components/marketing/site-header.tsx`, `components/marketing/site-footer.tsx`: branding and links
