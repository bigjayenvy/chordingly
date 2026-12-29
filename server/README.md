# Chordingly server

It does three jobs: group play, accounts and published songs. See `docs/SPEC.md`, Phases 3 and 4.

**Group play** links the phones in a group. It passes on the leader's name and which song they are on, and where. It never sees words, chords or titles.

**Accounts** keep each player's songs and sets, locked on their device with a key the server never gets. It stores no names or emails. Signing in is checked against Google's public keys, using the client id in `src/account/google.ts`.

**Published songs** are ones that players wrote and chose to show to everyone. A reviewer approves each one first. To add a reviewer, put their account number, from the bottom of Your account, in `REVIEWERS` in `wrangler.jsonc`.

## On your computer

```bash
npm ci --prefix server
```

```bash
npm run dev --prefix server
```

The browser tests (`npm run e2e`) start it themselves, but need the first command once.

## Putting it online

It runs on Cloudflare Workers.

1. In the Cloudflare dashboard, open Workers & Pages, create a Worker and import this repository.
2. Set the root directory to `server` and the deploy command to `npx wrangler deploy`.
3. In the app's host, set `VITE_GROUP_URL` to the Worker's address with `wss://` in place of `https://` and no slash at the end. Then build the app again.

Sites that may use it are listed as `OUR_SITES` in `src/index.ts`.
