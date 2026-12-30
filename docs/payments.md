# Taking payments with PayPal

Premium costs US$9 for one month. Nothing renews by itself: people pay again when they want another month. The price is in `src/premium/plan.ts`.

People can pay by card or with a PayPal account, on PayPal's own page. PayPal decides for each person whether a card works without an account.

A payment button made on PayPal's site wouldn't do. It doesn't tell the server which player paid, so premium couldn't start by itself.

Never put the secret in this repository, a chat or a screenshot. It lets anyone act for your PayPal account.

## Going live

Premium starts to cost money on the day in `CHARGE_FROM` in `src/premium/limits.ts`, by itself. The terms name the same day. Before then:

1. In PayPal, turn on **PayPal account optional** in the settings for website payments, so that people can pay by card.
2. At [developer.paypal.com](https://developer.paypal.com), switch **Apps & Credentials** to **Live** and create the app `Chordingly` there.
3. In Cloudflare, open the Worker `chordingly-group`, then **Settings**, **Variables and Secrets**. Replace the values of `PAYPAL_CLIENT_ID` and `PAYPAL_SECRET` with those of the live app. Both stay of the type **Secret**.
4. Buy a month once with real money. Accounts that approve songs have premium already and see no button, so this takes another account. Put its number in `TRY_BUYING` in `server/wrangler.jsonc`.
5. Refund that payment in PayPal, and check that the month goes again.

If the keys are wrong or missing on the day, nobody can pay. Without keys the server keeps premium free. With test keys it can't tell, so do step 4.

## Trying without real money

Set `PAYPAL_LIVE` to `no`, use the keys of the **Sandbox** app, and add an account to `TRY_BUYING`. Test payments never count once `PAYPAL_LIVE` is `yes`.

Refunds are made by hand in PayPal. Chordingly notices a full refund of someone's last payment within about 6 hours of use, and takes that month off again.
