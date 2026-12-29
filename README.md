# Chordingly

A hands-free guitar chord player. Paste a song, tap the tempo and play. Chordingly keeps your place, so both hands stay on the guitar.

**Status:** Phases 1 (player) and 2 (set-lists) are built and being tested on real phones. See [`docs/phone-test.md`](docs/phone-test.md). It is a web app with no accounts and no backend. Songs you add stay on your device.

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
