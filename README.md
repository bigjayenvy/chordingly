# Chordingly

A hands-free guitar chord player. Paste a song, tap the tempo and play. Chordingly keeps your place, so both hands stay on the guitar.

**Status:** Phases 1 (player), 2 (set-lists) and 3 (group play) are built and being tested on real phones. See [`docs/phone-test.md`](docs/phone-test.md). Phase 4 has accounts with locked sync, publishing original songs, and premium. Payments through PayPal are built, and off until they are set up as in [`docs/payments.md`](docs/payments.md). From Phase 5 it has listening, which pauses a song when the player stops, and moving guitar tab. Group play and accounts need the small server in [`server`](server/README.md), and stay hidden without it. Songs you add stay on your device. If you turn on sync, they are locked there first, with a key only you have.

- [`docs/SPEC.md`](docs/SPEC.md): what we are building, and the build steps
- [`docs/ui-ux-plan.pdf`](docs/ui-ux-plan.pdf): the screens
- [`brand/`](brand): colours, type, logos and wording
- [`songs/`](songs): the included songs, in ChordPro format

## Run it

Needs Node 22.

```bash
npm install
npm run dev
```

`npm test` runs the unit tests, `npm run e2e` the browser tests, and `npm run build` makes the site in `dist/`.
