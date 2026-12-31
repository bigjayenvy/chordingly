# Taking payments with PayPal

Premium costs US$9 for one month. Nothing renews by itself: people pay again when they want another month. The price is in `src/premium/plan.ts`.

People can pay by card or with a PayPal account, on PayPal's own page. PayPal decides for each person whether a card works without an account.

A payment button made on PayPal's site wouldn't do. It doesn't tell the server which player paid, so premium couldn't start by itself.

Never put the secret in this repository, a chat or a screenshot. It lets anyone act for your PayPal account.

## Starting to charge

PayPal is set up for real money, and one real payment went through on 31 December 2026. Premium is free until `CHARGE_FROM` in `src/premium/limits.ts` is set.

1. Choose a day at least 30 days ahead, as the terms promise.
2. Set `CHARGE_FROM` to it, and in `legal/terms.md` change "right now" in the part about premium to "until" that day. A test checks that they are the same. Home then tells everyone.
3. On that day premium costs money by itself.

If the keys in Cloudflare change, buy a month once with an account in `TRY_BUYING`, and refund it.

## Trying without real money

Set `PAYPAL_LIVE` to `no`, use the keys of the **Sandbox** app, and add an account to `TRY_BUYING`. Test payments never count once `PAYPAL_LIVE` is `yes`.

Refunds are made by hand in PayPal. Chordingly notices a full refund of someone's last payment within about 6 hours of use, and takes that month off again.
