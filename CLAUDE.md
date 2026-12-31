# Chordingly

A hands-free guitar chord player. The phone sits an arm's length away, in the dark, with both of the player's hands on the guitar.

- Read `docs/SPEC.md` before writing code. Screens are drawn in `docs/ui-ux-plan.pdf`.
- Build **Phase 1 only**. Do not start later phases without being asked.
- Take every colour, font and size from `brand/tokens.css`. Do not invent values.
- UI wording follows `brand/brand-book.md`. Where the spec gives exact wording, use the spec.
- Songs a user adds stay on their device, unless they turn on sync, and then only locked copies that the server can't read (except for a player who turns on unlocking by email, which keeps their key on the server). Never send readable lyrics or chords to a server, log or analytics tool, except an original song the player chooses to publish.
- Never add a real song unless it is public domain or we hold a licence. No scraping of chord sites.
- Do not use GPL libraries. Write our own chord parser.
- Work in small steps. After each step run the tests, then tell the owner what to try on a real phone.
