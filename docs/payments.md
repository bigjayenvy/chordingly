# Taking payments with PayPal

Premium has a free trial of 7 days, then costs US$5 a month for 6 months, then US$15 a month. The numbers are in `src/premium/plan.ts`. The server makes this price plan at PayPal by itself, the first time someone buys.

Never put the secret in this repository, a chat or a screenshot. It lets anyone act for your PayPal account.

## 1. Try it without real money

1. Open [developer.paypal.com](https://developer.paypal.com) and sign in with the PayPal **Business** account of Big Cave Studios.
2. Open **Apps & Credentials**, choose **Sandbox**, and create an app called `Chordingly`. Turn on **Subscriptions** if it asks what the app may do.
3. In Cloudflare, open the Worker `chordingly-group`, then **Settings**, **Variables and Secrets**. Add two, both of the type **Secret**. Cloudflare drops the other type at the next update.
   - `PAYPAL_CLIENT_ID`: the app's Client ID
   - `PAYPAL_SECRET`: the app's secret key
4. In Chordingly, sign in with the owner's account and open Your Account, then **Plan**. A button to start the trial shows, with "Test mode". Only accounts listed in `REVIEWERS` see it.
5. Pay with a sandbox buyer: in the PayPal dashboard under **Sandbox**, **Accounts**, there is a personal account with its own email and password.
6. Check that it says when the trial ends, and that **Cancel premium** works.

## 2. Go live

Do these in this order, as people can pay from the last step on.

1. The terms and the privacy policy cover the price, renewal, cancelling and refunds, and are shown on the site.
2. Create the same app under **Live** in PayPal, and replace the two secrets in Cloudflare with its values.
3. In `server/wrangler.jsonc`, set `PAYPAL_LIVE` to `yes`. Reviewers can now buy with real money. Buy it once yourself, cancel, and refund it in PayPal if anything was charged.
4. In `src/premium/limits.ts`, set `FREE_FOR_ALL` to `false`. From now on premium has to be paid for, and everyone sees the button.

Refunds are made by hand in PayPal. A refund doesn't end a subscription, so cancel that too.

Changing the price in `src/premium/plan.ts` makes a new plan for new subscribers. Those who already subscribe keep the old one, but the app would show them the new numbers. Change that first.
