# Moving to chordingly.com

The site and the server both run on Cloudflare. Namecheap keeps the domain name. Vercel stays for previews. The earlier address, chordingly.vercel.app, sends people on (`src/moved.ts`), and whoever has songs there can take them along first. Don't make it a plain redirect, as those songs could then never be reached, and phones that keep the app would never update. chordingly.com has been live since 30 December 2026.

Cloudflare adds its Web Analytics script to pages by itself. `no-transform` in `public/_headers` stops that, as the privacy policy promises no analytics.

Cloudflare's free plan may be used for a business, and Vercel's may not. Check both before launch, as terms change.

## 1. The site on Cloudflare

1. In the Cloudflare dashboard, open **Workers & Pages**, create a Worker and import `bigjayenvy/chordingly` again. This is a second one, beside `chordingly-group`.
2. Name it `chordingly`. Leave the root directory empty. Deploy `chordingly-group` first, as this one asks it for the titles of songs (`services` in `wrangler.jsonc`). Use `npm run build` to build and `npx wrangler deploy` to deploy.
3. No build variables are needed. The live site knows the server's address.
4. Deploy. The app opens at `https://chordingly.vistafrommanila.workers.dev`. Try it there first.

## 2. The domain

1. In Cloudflare, choose **Add a domain**, type `chordingly.com`, and pick the free plan. It shows two nameservers.
2. In Namecheap, open **Domain List**, then **Manage** beside chordingly.com. Under **Nameservers** choose **Custom DNS** and enter those two. This can take up to a day. Email on the domain stops unless its records are copied to Cloudflare first.
3. Once Cloudflare says the domain is active, open the `chordingly` Worker, then **Settings**, **Domains & Routes**, and add `chordingly.com`.
4. Send `www` to it: open the domain, then **Rules**, **Overview**, and choose the template **Redirect from WWW to root**. Let it make the DNS record it asks for. `www` must not open the app itself, as songs and Google sign-in would not work across the two addresses.

## 3. Google sign-in

In the Google Cloud console, open the Chordingly client under **Clients**:

- Authorised JavaScript origins: add `https://chordingly.com`
- Authorised redirect URIs: add `https://chordingly.com/`, with the slash

Under **Audience**, press **Publish app** so that anyone can sign in.

## Signing up with an email address and a password

Until this is set up, only Google shows. It needs the domain, as nobody can send mail from a `vercel.app` or `workers.dev` address.

1. Make an account at [resend.com](https://resend.com) and add the domain `chordingly.com`. It shows a few DNS records. Add those in Cloudflare, under the domain's **DNS**, and wait until Resend says **Verified**.
2. In Resend, make an API key that may only send.
3. In Cloudflare, open the Worker `chordingly-group`, then **Settings**, **Variables and Secrets**. Add `RESEND_API_KEY` with the type **Secret**. Never put the key in a chat or a screenshot.
4. The sender is `EMAIL_FROM` in `server/wrangler.jsonc`. Change it if you want another address.

## 4. Songs

Songs are kept for each web address. On the old address, open Your Account and use **Save a copy**. On chordingly.com, use **Open a copy**. Anyone who syncs only has to sign in and enter their recovery code.

## 5. Turning things on

Accounts, publishing and the legal pages are on. Google has to list `https://chordingly.com/` as an authorized redirect URI before anyone can sign in there.

| What | Where | When |
| --- | --- | --- |
| The day premium starts to cost money | `CHARGE_FROM` in `src/premium/limits.ts` | 1 February 2027, by itself |
| GetSongBPM | `VITE_GETSONGBPM_KEY` in the build variables | Once the site is on its own domain |

MusicBrainz lets commercial products use its data only with a plan. Settle that, or turn the lookup off, before charging anyone.
