# Property Hub

Tenant portal and owner back office. Static site (GitHub Pages) + Supabase.
Site address once Pages is on: https://jmb613.github.io/Property-Management/

This repository is public. Never commit tenant data, passwords or secret keys.
The key in `config.js` is the publishable key; row-level security protects the data.

## One-time setup
1. **GitHub Pages:** Settings > Pages > Deploy from a branch > `main` / root.
2. **Google Cloud Console:** create an OAuth client (Web application), audience External, published.
   - JavaScript origin: `https://jmb613.github.io`
   - Redirect URI: `https://rqmjoqsvjlodqwrvwccy.supabase.co/auth/v1/callback`
3. **Supabase > Authentication > Sign In / Providers > Google:** enable, paste client ID and secret.
4. **Supabase > Authentication > URL Configuration:** Site URL and Redirect URL = the site address above.
5. **First admin** (Supabase SQL editor, lowercase):
   `insert into public.admins (email) values ('you@gmail.com');`

## Online bank payments (off by default, not yet tested against Stripe)
1. Create the Stripe account in the property owner's name and bank. Start in test mode.
2. Add a webhook to `https://rqmjoqsvjlodqwrvwccy.supabase.co/functions/v1/stripe-webhook` with events
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed`, `charge.dispute.created`.
3. Add Supabase Edge Function secrets `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`.
4. Test a payment end to end, then turn on in the site under Settings.
