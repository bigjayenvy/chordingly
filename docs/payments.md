# Taking payments with PayPal

Premium costs US$9 for one month. Nothing renews by itself: people pay again when they want another month. The price is in `src/premium/plan.ts`.

People can pay by card or with a PayPal account, on PayPal's own page. PayPal decides for each person whether a card works without an account.

A payment button made on PayPal's site wouldn't do. It doesn't tell the server which player paid, so premium couldn't start by itself.

Never put the secret in this repository, a chat or a screenshot. It lets anyone act for your PayPal account.

## 1. Try it without real money

1. The **Sandbox** app `Chordingly` at [developer.paypal.com](https://developer.paypal.com) gives two keys. They are in Cloudflare, in the Worker `chordingly-group`, under **Settings**, **Variables and Secrets**, both of the type **Secret**:
   - `PAYPAL_CLIENT_ID`: the app's Client ID
   - `PAYPAL_SECRET`: the app's secret key
2. In Chordingly, sign in with an account that approves songs and open Your Account, then **Plan**. A **Pay US$9** button shows, with "Test mode". Only accounts listed in `REVIEWERS` see it.
3. Pay with a pretend card, or with the **Personal** account under **Sandbox accounts** at PayPal.
4. Check that it says until when you have premium.

## 2. Go live

Do these in this order, as people can pay from the last step on.

1. Put the changes in `docs/premium-legal-draft.md` in the terms and the privacy policy, once legal has approved them.
2. In PayPal, turn on **PayPal account optional** in the settings for website payments, so that people can pay by card.
3. Create the same app under **Live** in PayPal, and replace the two secrets in Cloudflare with its values.
4. In `server/wrangler.jsonc`, set `PAYPAL_LIVE` to `yes`. Reviewers can now buy with real money. Buy it once yourself, and refund it in PayPal. Test payments no longer count.
5. In `src/premium/limits.ts`, set `CHARGE_FROM` to the first day premium costs money. Home now tells everyone. The terms promise 30 days.
6. On that day, set `FREE_FOR_ALL` there to `false`. From now on everyone sees the button.

Refunds are made by hand in PayPal. Chordingly notices a full refund of someone's last payment within about 6 hours of use, and takes that month off again.
