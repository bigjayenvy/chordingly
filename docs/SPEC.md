# Chordingly build spec, Phases 1 to 4

## Goal

Someone at a campfire can open the site, choose or add a song, and play it from start to finish without touching the screen.

**First audience:** campfire players. **Not built yet:** licensed songs. Hide any button for these rather than showing it disabled.

## Stack

- Vite, React and TypeScript
- IndexedDB for songs and settings
- Installable web app that works offline (service worker)
- Vitest for the parser and timing, Playwright for main journeys
- Static hosting. Only group play and accounts have a server.
- `/update.html` is for a device that holds on to an old version. It throws away the stored app, keeps the songs, and opens the newest.
- A new version is fetched in the background and shows on the next visit to Home, never during a song or while something is half typed.

## Screens

### 1. Home
- Logo, then the line: `You play, we scroll accordingly`
- Search field, placeholder: `Song, artist, chords…`. It searches the included library, the user's own songs and songs by players. Chords only find songs on this device.
- Main button: `Add a Song`. Label below it, in italics: `*Paste songs from the web or add your original composition`
- Link: `Try the demo` (plays Tiny Sun)
- Every title and every hint in a field is one line, also on a phone 320px wide. A title that is too wide gets smaller, down to about half its size, and only then ends in dots.
- Between the menu and the footer: `Sign Up for more` for whoever isn't signed in, and `Upgrade to Premium` for whoever is and doesn't have it.
- Menu at the bottom of Home, Set-lists, the lists of songs and `Your account`: `Home`, `Set-lists`, `Your songs`, `Account`. The other theme has a round button on top, named after what it switches to. On a phone on its side the menu ends the page instead.
- The search suggests nothing until something is typed. From the first letter a list below the box narrows with each one, up to eight songs. Each has its picture, and beside the artist how often it was played: by everyone when it is published, or `by you` when only this device counts. A song with just that name comes first, and one or two letters only count at the start of a word. Enter opens the first.
- On a phone the menu and the logo step aside while the list is open, so that everything in it stays above the keyboard. The list ends above the keyboard and scrolls by itself, so the search box always shows, also when an iPhone moves the page up. `Close`, or a tap anywhere else, brings them back.
- Home itself has no list of songs, and there is no page with all of them: the search finds them. The player's own lists, under `Your account`, show each song with who played it first (or else who wrote it), its chords, key, how long ago, how often it was played on this device, a button to play it at once, and a star. Resuming after a pause doesn't count as another play. It also has `Starred` and `Your songs`. The footer is three short lines: About, questions and the legal pages, then where song details come from, then `Chordingly by Big Cave Studios`.
- No match: `Not in your songs yet`, with `Add a Song` and `Search the web`. The second opens a normal web search in a new tab.

### 2. Add a song
1. **Add:** `How will you play it?` with `Chords` (chosen) or `Tabs`, an example of what to paste for that choice, then a large text box with the hint `Paste or type your lyrics and chords here`. Accept chords-over-lyrics text and ChordPro. `Add from a link` fills the box from a link to a text file. It never reads web pages: it offers to open the page, to copy the song by hand.
2. **Check:** `Preview` beside each section plays just that section, with the bars as they are now, and − and + there change them. `How to make a line slower or faster` opens the guide about bars, with a line to try it on. The link is on the first step too. Each time someone starts adding or editing a song it opens by itself, but not again between the steps, until `Do not show again` is ticked. Every line shows its bars. Show detected sections and chords. Mark unclear chords with a dashed outline and a question mark. Tap a chord to edit, move or delete it. The line being edited opens in place and looks as it does on paper: the words to type, with the chords above them. A tap above a word adds a chord there, and a chord is dragged to another letter, with a mark on the letter it is over. `Add chord` and the chords the song uses most put one above the next word, or rename the one that is open. An open chord also has its name to type, and `Move left` and `Move right`. A long line moves sideways, chords and words together. Below are its duration in bars, `Add New Line`, and what else the line could be when it was read wrong: `Read as chords`, `Read as words`, `Make it a heading` or `Make it a line`. Above are duplicate, remove and close. Tab keeps its own editor. A section can be renamed, and duplicated with all its lines. A new line that is left empty goes away.
   At the top of this step and the two below, `Chords & lyrics`, `Song details` and `Tempo` lead straight to each.
3. **Details:** title (required), originally played by, composed by, key, capo, tuning, time signature, bars per line. A tuning is standard until another is chosen, or the sheet names one. In a drop or open tuning, a chord's shape says that it is for standard tuning. With a title and an artist, look up the composer and tempo in MusicBrainz and AcousticBrainz, and guess the bars per line from the song's length. When the database doesn't know the composer, `Search the web for the composer` opens an ordinary web search. When nothing has that exact name, ask MusicBrainz which artist is meant, as it knows other spellings, forgive one slip in five letters, and say which song the answer is for. A wrong artist or composer is replaced, with `Use what I typed` to undo it; naming only some of the writers isn't wrong. Saved songs that weren't looked up yet are looked up in the background, once, with another try each minute while the databases are busy, whenever nothing is being played or edited, and Song ready then says what was changed. Send only the title and artist. Never replace what the user typed. GetSongBPM gives the time signature when the app is built with `VITE_GETSONGBPM_KEY`. In return, Home links to its site. `Next` waits while a song is looked up, for ten seconds at most. Changing the key of a saved song moves its chords, unless the player unticks that.
4. **Tempo:** tap along, four taps or more, with `Slower` and `Faster`. Show the BPM. `Check the tempo online` asks the song databases, and changes the tempo only when they are sure: it is listed, or at least three measurements and more than half agree. Otherwise it offers what it found, and a web search. A song has one tempo. Only the bars of a line make it slower or faster.
5. Save on the device and open Song ready.

**An unfinished song** is kept on the device as it changes, with the step it was at and a part that is half typed, so closing the app loses nothing. Home has `Continue writing` and its title below `Add a Song`, which opens that step. The first step says that it isn't finished yet, with `Continue writing`, and `Delete draft`, which asks first. There is one at a time. It doesn't sync and isn't in the copy of the player's songs.

**A song without a tempo** is one that was brought in while songs could be imported. It plays at 90, and its page asks to `Set the tempo` until that is done, the databases know it, or the player says that it is right.

**Editing a saved song** uses steps 2 to 4. Every change is saved at once, so there is no `Next` or `Use this tempo`, only `Done editing`. `Undo all changes` goes back to how the song was when editing began. Without a title or any lines it isn't saved, and says so.

### 3. Song ready
The song's picture stands beside its title, `Originally played by` and `Composed by`. Below it: Key, Capo and Tempo side by side, and Tuning on a line of its own with its strings, then a card with `View mode`, and a row each for `Highlights on play` and `Pause when I stop` (switches), then one large `Play Now`. Below it, two by two: `Add to set`, `Share and Play`, `Share song` and `Story picture`. All of it, down to `Play`, fits on a phone without scrolling. A song of the player's own keeps `Edit`, `Publish` and `Delete` in reach at the bottom. A public one has `Report this song` on top.

A song can have a picture, added under `Song details` and kept square and small with the song. It syncs, goes into the copy, and is published with it, where the approver sees it first. A song without one gets artwork that the app draws. The artist and the composer are plain text, and lead nowhere.
- Hide a credit row when it is empty.
- Below everything else are the `Chords and lyrics`, in the key of the song, for people and search engines to read. The upper half shows and fades out. `Show all` opens the rest like a drawer, and `Show less` closes it.
- Only who added a song can change its key and tempo, on its edit page. Any other song plays as it was made. A set can still have its own.

### 4. Player
**Default view:** Sheet View on every device. Remember the user's own choice after that.

- **Campfire View:** the current line as large as fits, chords above the right words, and the next line below in `ink-next`.
- **Sheet View:** the whole song in a monospaced font, a highlight on the current line, and automatic scrolling that keeps it in the upper half of the screen.
- **Always visible:** section name, and a bar with the time left on the current line. It is full when the line starts and empty when the next one begins. It stays full during the count-in. With less motion it takes a step on each beat.
- **Count-in:** always four seconds, whatever the tempo, with a big 4, 3, 2, 1 below the first line to play. Also use it on every resume.
- **Highlight:** one box around the whole current line, chords and words. It doesn't move within the line. `Highlights on play` on Song ready turns it off and on. So does `Highlights` in the player, always in sight at the top. Nothing else moves, and the choice is kept on the device for every song. Tabs have no box.
- **Header:** two bands. The first has a way back, the title, and below it the original artist, key, capo, the tuning when it isn't standard, and BPM. The second has the section, how many bars the line has, and `Highlights`. The time left runs along the lower edge of the line's box. With the highlights off, and in Tabs, it runs along the lower edge of the header. In Sheet View each section has its name beside its colour, and a line between it and the next.
- **Controls:** hidden while playing. Moving a mouse shows them for 3 seconds. A round `Pause` button floats at the bottom, in the middle, whenever they are hidden. On a phone on its side it stands beside the song.

| Action | Result |
|---|---|
| Tap an empty area | Pause and show controls |
| Tap a line while paused | Move to that line |
| Tap a section | Jump to that section |
| Slower / Faster, only in the player's own song | One bar more or less for the line that is lit, from 1 to 8. The song keeps its tempo and its place |
| The small row at the bottom | `Start Again`, the other view, `Stop` and `Home`, each an icon above a word. Also `Tabs`, `Stop listening` and `Next song` when they apply |
| − and + around the bars at the top, only in the player's own song | The same, without opening the controls |
| Type over the bars, only in the player's own song | The same for the line that was lit when typing began |
| Either of these | Saved in the song at once, also from a set. In any other song the bars only show, and there is no `Slower` or `Faster` |
| Space, or a page-turn pedal | Pause or resume |

### 5. Chord pop-up
- **Touch:** tap a chord to open it, and tap again or elsewhere to close. That closing tap must not pause the song.
- **Mouse:** hover to open, leave to close. **Keyboard:** focus to open, Escape to close.
- Shows the name, six strings, frets, open and muted strings, and finger numbers.
- Opening it never pauses the song. It must not cover the current line. Flip or move it if there is no room.
- Reference shape, GM7, low E to high e: frets `3 2 0 0 0 2`, fingers `3 1 - - - 2`.
- Cover major, minor, 7, M7/maj7, m7, sus2, sus4, add9, dim and slash chords. If a shape is unknown, say `No shape for this chord yet`.

## Song data

```ts
type Song = {
  id: string; title: string;
  originalArtist?: string; composer?: string;
  rights: 'public-domain' | 'original' | 'licensed' | 'private';
  key?: string; capo: number; bpm: number; tuning?: string;
  beatsPerBar: number; barsPerLine: number; pickupBeats: number;
  sections: { name: string; lines: Line[] }[];
};
type Line = { lyric: string; chords: { name: string; at: number }[]; bars?: number };
```

`at` is the position in the lyric. `bars` overrides `barsPerLine` for one line. Songs a user adds always get `rights: 'private'`.

Files in `songs/` are ChordPro with a few extra `x_` fields that match this type.

## Timing

- Line length in seconds = bars x beatsPerBar x 60 / bpm.
- When `bars` isn't set, a row of only chords gets two or four times as long if it has that many times the chords of a sung line.
- Lines start on the first full bar. Pickup words are sung just before it, so move the highlight early by `pickupBeats`.
- Work from a clock (`performance.now()` or the audio clock), never by adding up timer ticks, so it does not drift.
- A tempo change keeps the current position within the line.
- Keep the screen awake while playing (Screen Wake Lock). Ask for it again when the tab returns, and carry on quietly where it is not supported.

## Parser rules

- A line is a chord line when nearly all its words are valid chords. Watch for lyric words such as "A" and "Am".
- Read section names such as `[Verse 1]`, `Chorus:` and `[Intro]`.
- Keep chord positions when tabs or uneven spaces are used.
- Lines above the first section, with no chords, are notes such as the tuning. Show them in Check, but don't play them.
- Ignore tab staves for now and tell the user they were skipped.
- Treat pasted text as plain text. Never render it as HTML.

## Library

- `amazing-grace.cho`, `auld-lang-syne.cho`, `red-river-valley.cho`: public domain, shown in the library.
- `tiny-sun.cho`: our own demo song.
- The chords, tempos and bars are simple starting arrangements. A guitarist must play each one through before launch.

## Accessibility

- Text contrast of at least 4.5:1 in both themes. Player controls at least 48px high.
- Never show the current line or beat by colour alone.
- When reduced motion is on, change lines without sliding.
- Everything works with a keyboard.

## Done when

1. A new visitor can start Amazing Grace in two taps from Home.
2. A typical chords-over-lyrics sheet can be pasted, checked and playing in under a minute.
3. After a five-minute song, the highlight is within 100 ms of where the tempo says it should be.
4. The phone stays awake for a whole song on current iPhone and Android browsers that support it.
5. After one visit, the library and saved songs open and play in aeroplane mode.
6. No network request ever contains lyrics or chords that anyone but the player can read, except a song they publish themselves.
7. Three guitarists each finish a song without touching the screen.

## Build steps

1. Project setup, tokens, fonts and both themes
2. Song type, ChordPro parser and the included songs, with tests
3. Timing engine, with tests
4. Campfire View, then Sheet View
5. Chord pop-up and transposing
6. Home and search
7. Add a song: paste, check, details, tempo
8. Offline, install and wake lock
9. Accessibility pass and real-phone testing

## Phase 2: set-lists

- **Set:** a name, and songs in the order they are played. Each song is in a set once. Shows `3 songs, 11 minutes`, and the time of each song at its tempo in this set.
- **Order:** drag `Move`, use its arrow keys, or `Earlier` and `Later` on the song's page.
- **Per set:** key, capo, tempo and a note. What isn't changed here follows the song. The tempo is changed on the song's page in the set. While a set plays, bars can be changed as anywhere else, and belong to the song.
- **Playing:** `Start set` plays the first song. Two seconds after a song ends, `Next up` shows the next one, its details and the note. `Play` or a pedal starts it. The screen stays awake. The last screen says `That's the set. Nice one.`
- Sets stay on the device, like songs, and work offline. Deleting a song takes it out of every set.

## Phase 3: group play

- **Start:** `Share and Play` on a song or a set asks for the leader's name, then shows a QR code, a link and how many people follow. `Start for everyone` plays.
- **Following:** the same song, key, line, view and speed at the same moment, with the original artist and composer. Followers have no controls, but can open chord shapes. `Leave` goes Home.
- **Moments:** `You're in.` while waiting, `Sam paused the song.`, `Next up` between songs in a set, and a message when either side loses its signal. A follower's song carries on and catches up.
- **Only songs we may share:** songs with `rights` of `private`, which is every song a user adds, are never mirrored. Followers see `Sam is playing a song of their own.` This needs legal advice before it changes.
- **What is sent:** the leader's name, and the song's id, key, capo, tempo, view and position. Never words, chords or titles, as each phone already has the shared songs. The server refuses anything else.
- **Timing:** every phone measures its clock against the server's. Screens change line within 100 ms of each other.
- **Server:** one Cloudflare Durable Object for each group. It listens only to the leader, and forgets a group when it ends or after 12 hours.
- The live site knows the server's address. Any other build hides this until it has `VITE_GROUP_URL`.

## Phase 4: accounts and premium

Built in four steps: accounts with sync, publishing, premium, and payments.

### Accounts and sync

- **Needed to add songs and make set-lists.** Whoever opens one of those pages without an account gets `Sign in` there, with why, and then the page they came for. Playing songs, the demo and following a group need no account, and songs that were added before stay and can be played and edited.
- **Signing in comes first.** Whoever opens `Your account` without being signed in gets `Sign in`, with `Sign up` beside it: an email address and a password first, and `Continue with Google` below. All of it shows on a phone without scrolling. Signing up, and `Forgot password?`, email 6 numbers that show the address is theirs. The code works once, for 10 minutes, and for five guesses. Until it is typed there is no account. The same person has one account either way, when Google itself looks after the address. A password has at least 8 characters. It is stretched on the device (PBKDF2, 600,000 rounds), so it never reaches the server, which scrambles it again with a salt. Five wrong ones lock the login for 15 minutes, and a new password opens it and signs other devices out. Email shows only once the server can send it. Until then the page has only Google and is called `Sign in or sign up`. A password opens the account, not the locked songs.
- **Your account** shows a profile (photo, name, accent colour, theme), sync with the recovery code hidden until asked for, the player's devices, their music, the plan and the storage used. The accent colours only this page. `Sync over Wi-Fi only` shows only in browsers that can tell, which leaves out Safari.
- **The old address:** chordingly.vercel.app sends everyone to the same page at chordingly.com. Whoever has songs or sets there first sees `Chordingly has moved`, with `Save a copy`, `Go to chordingly.com` and `Open my songs here for now`.
- **A copy of your songs:** On `Your songs` and `Your account`, `Save a copy` puts the player's songs, set-lists, speeds, keys, stars and profile in a file, and `Open a copy` adds what isn't there yet. It never replaces anything: a song changed on both sides comes in as a second one. It needs no account, and the file is readable by whoever has it.
- **Devices** are a list the devices keep themselves, synced locked: the kind of device and when it last synced. Signing out takes a device off, and so do 90 days without a sync. Only the player sees their name and photo. Each account has its own: when someone else signs in on the same device, the last one's are put aside there until they come back. Songs stay with the device. They sync locked, as a small square without the camera's own notes.
- **Sign in** with Google, on Google's own page. The app asks for an email address only to show who is signed in. Google's proof holds it too, so it passes through the server once and is never stored. The server knows a person by a scrambled number.
- **Locked copies:** the owner chose this on 29 December 2026 as the one exception to songs never leaving the device. Songs, set-lists, and each song's tempo and key are locked on the device before they are sent (AES-GCM, with ids hidden by HMAC). The server can't read them.
- **Unlocking a new device:** the owner chose approving with a tap on 30 December 2026. After signing in, the new device asks. Any other device of the player's that has Chordingly open shows `Unlock this iPhone?` with `Not me` and `Approve`, at the bottom of any screen but the player. Both show the same 4-digit number. An ask lasts 10 minutes, and only one device asks at a time. The recovery code passes through the server locked with a key that only the two devices have. The number comes from both devices' keys, and the new one commits to its key before it sees the other's, so a server that swapped a key would show different numbers.
- **Recovery code:** 26 letters and digits, made on the first device. It is the key, so we can't recover it. It is the way in when no other device is at hand: a new device takes it by QR code or by typing. `I lost my code` deletes the locked copies and starts again with the songs on that device.
- **Syncing** happens when the app opens, two seconds after a change, when the signal returns and every five minutes. When two devices changed the same thing, the later change wins. An edit made during a sync is never lost.
- **Nothing to unlock:** a new device is asked to unlock only when something is locked in the account, such as a song, a set-list, a star or a name. The list of devices doesn't count. The devices say so, as the server can't see it. Otherwise it gets `Turn on sync`, which makes a new key.
- **Unlocking without another device:** a password locks the recovery code, and the server keeps only the locked code. Whoever signs in with an email address and a password gets this by itself: the same password opens the songs. With Google, they choose one under `Unlock a new device`. After a new password, the songs open with the old one, another device or the recovery code, and from then on with the new one.
- **By email, only for who turns it on:** then the server keeps the key, and gives it to whoever types a code sent to that address. The page says plainly that we could then open their songs. Turning it off deletes the key.
- **Signing out another device:** `Sign out` beside a device ends its sign-in. When it next connects it forgets the key, and says so. Its songs stay on it. One that hasn't been used since this exists can only go together with all the others.
- **Signing out** keeps the songs on the device. **Deleting the account** deletes everything on the server.
- Hidden until `src/account/google.ts` has a client id. `ON_LIVE_SITE` in that file turns accounts on for the live site.

### Publishing original songs

- **Offer:** `Publish song` on a song the player added. It shows who wrote it, which is changed in the song's details and not here, and asks for a composer when there is none. They tick one box about copyright, which is never ticked for them. Needs an account.
- **Approval:** nobody sees a song until a reviewer approves it. A no comes with a reason, which the writer reads. A changed song goes through approval again, and the old version stays up until then. An approval counts only for the version the reviewer saw. How a song stands is one line on its page, with `Publish changes` after an edit. The published copy tells its writer to open their own. On a device without that, `Edit it here` makes one from the published version.
- **Listen on:** the writer can add links to the song on Spotify, Apple Music and YouTube. The app and the server take links to these three only, and leave out what tracks people. They show as plain links, never as a player inside the page.
- **Share this song** on a public song, and on the writer's own once it is published, opens the phone's way to share, or copies the link.
- **Picture for links:** the approver's device draws one with the title, the artist and the first chords, and the server keeps it. `/share/<name>.png` gives it to Facebook and others. Included songs have theirs in `public/share/`, made with `scripts/pictures.mjs`. A song without one shows `share.png`.
- **Artist page:** `/artist/inflo`, one link for a band's bio. `Artist page` under `Your account` makes it: a photo, a name, a few words, and links to Spotify, Apple Music, YouTube, Facebook, Instagram, TikTok and X. It needs a published song first, and a tick that they may speak for the artist. It lists all songs that account has published. A song's page doesn't lead to it: the artist shares the link. A reviewer approves each version, and the old one stays up until then. The address stays when the name changes, and the second artist with one name gets a number. It is free, and the picture for links has their photo.
- **Story picture:** `Make a story picture` on a public song draws a tall picture, 1080 by 1920, with the title, the artist, the first chords and a QR code of the song's page. It has the artist's photo if they have a page, and the song-line pattern if not. The top and bottom stay empty, as Instagram and Facebook put their buttons there. It can be shared or saved, and the page says to add a link sticker, as nobody can scan their own screen.
- **Gig poster:** `Make a gig poster` on the artist's page draws an A4 page to print, in Daylight colours to save ink, with an optional line for when and where. Its QR code leads to the artist's page, which lasts, and not to a group, which doesn't.
- **Playing now:** when an artist with a page leads `Share and Play`, a switch shows the group on their page, with `Join`. It is off until they turn it on, and then stays as they left it. The page shows it only while the leader is connected, and looks again once a minute. The server checks that the group is theirs.
- Both pictures are drawn on the device.
- **Your numbers:** under `Your account`, an artist sees how often each published song was opened, played and listened to elsewhere, and their page opened, in the last 30 days or in all. An opening counts after 3 seconds, and playing along with a group counts as playing. Each device counts once a day, remembers that by itself, and says nothing about who it is. The writer's own visits don't count, and neither do those from a browser with Global Privacy Control. The server keeps one number for each day. Everyone sees how often a song was played in all, in the search. The rest is only for the artist. Anyone could send false counts, so they are for the artist's interest and nothing is paid or ranked by them.
- **Once it is sent** the page goes to its top, where a box in `chord` colour says `Waiting for approval`. The box is `good` once the song is out there, and `alert` with the reason when it was declined. Sending it again needs a new tick.
- **Your songs** can be shown by how they stand: `All`, `Published`, `Waiting` and `Rejected`, each with how many. The choice shows once a song was sent in. A rejected song, or version, isn't kept on the server, only the reason is. It stays on the player's own devices.
- **How a song stands** is on top of the writer's own copy, above its title: `Not published` with `Did you write it?` and `Publish it` before it is sent, `Waiting for approval`, why it was declined, and in `chord` colour `You've changed this song` with `Publish changes`. On most phones `Play` still shows at once. Once it is published and the same, it only says `Published` below everything else.
- **Taking it back:** the writer can at any time. Deleting the account takes their songs down too.
- **Finding:** search finds them. To its writer a published song is one song: the search shows only their own copy, and `Share and Play` there plays the copy everyone has. They can be played, put in a set and played together. An opened one also works offline.
- **Reports:** anyone can report a published song. A reviewer keeps it up or takes it down, and it then goes from every phone that had it, the next time that phone opens Home.
- **Stopping a writer:** with a no, a reviewer can also stop the writer from publishing. All their songs go, the writer sees why, and it lasts after they delete their account. A reviewer can undo it, and the writer can then send songs again.
- **What is sent:** this is the only place where readable words and chords leave a device, and only when the player asks for it. The server checks every song itself and keeps no more than the song and an account number.
- **Songs and artist pages to approve** always shows on a reviewer's own account page, also when nothing is waiting. Nobody else sees it. It is a list of titles. Each opens a page with the song, a preview that plays, `Edit`, and the decision. What a reviewer changes goes only to what is published. The writer's page then says so, and offers `Use it here too` and `Publish mine`.
- **Reviewers** are listed by account number as `REVIEWERS` in `server/wrangler.jsonc`. The number is at the bottom of `Your account`.
- **Emails to `ADMIN_EMAIL`:** each payment at once, with the account number, and once a day how many people signed up. Never a player's name or address.

### Premium

- **In premium:** sync, publishing more than 10 songs (up or waiting, and correcting those is free), leading `Share and Play`, and more than one set-list. Everything else is free, including following a group. A small crown stands on whatever is part of premium, and screen readers hear `Part of premium`.
- **Free for everyone for now.** `CHARGE_FROM` in `src/premium/limits.ts` is the day that ends, for the app and the server, and empty means no day. Once it is set, Home tells everyone, and a test checks that the terms name the same day. Until PayPal is set up for real money, the server keeps premium free.
- **Price:** US$9 for one month. No trial, and nothing renews by itself.
- **Paying** goes through PayPal, on its own page, which shows the form for a card first. The server makes each order with the account number, takes the payment once it is agreed to, and asks PayPal how it stands. Nothing the browser says about a payment counts. A payment that is paid back ends its month. Set up in `docs/payments.md`.
- **On `Premium`** people see the price, and until when they have paid. Someone can pay for the next month from a week before the end, and loses no days. Home and Your account say so 3 days before the end and for a week after it. `Add songs by playing it` is listed as coming later, so nobody pays for what isn't there.
- **Nobody loses anything.** Set-lists made before are kept and can be played and changed. When premium ends, changes wait on the device, and everything in the account can still be fetched. A published song stays up, and its writer can still correct it or take it back.
- **The server holds the limits** on sync, publishing and leading a group by itself. Set-lists are only on the device, so the app holds that one.
- **Without paying:** reviewers, and the accounts in `PREMIUM_ACCOUNTS` in `server/wrangler.jsonc`. They see no button to pay. Accounts in `TRY_BUYING` can buy before everyone else.
- Hidden with accounts on the live site.

### Legal texts

- **Terms of use** and **Privacy policy** are pages of their own, linked at the bottom of Home, where people sign in and where they publish. Their text is in `legal/`, as plain Markdown.
- **In force** since 30 December 2026. The start of each text also says when it was last changed, and what. Keep that right with every change. `LEGAL_READY` in `src/legal/legal.ts` turns them off, and a test refuses to have it on while a `[blank]` is left in either text. Accounts on the live site need them.
- When what the app sends or keeps changes, the privacy policy has to change with it.

### Addresses

- Only the page of a song or an artist has an address without `#`: `/song/chords-lyrics-ewan-by-imago-pub` for a song that everyone can open, and `-per` at the end for one of the player's own. Two with one name are told apart by a date and time to the millisecond before the end. Old links go on working and move to the new address.
- The server gives a published song its name when it is approved, and it stays when the title changes. The app names the player's own.
- `site/worker.ts` runs on the site for these pages only. It gives a public song its own title and description for search engines, and lists them all in `/sitemap.xml`. A player's own song asks not to be listed, and opens only on their devices.

### About and questions

- `/about` and `/faq` are plain pages outside the app, so that search engines can read them. They are `about.html` and `faq.html`, linked at the bottom of Home. The questions stand there twice, once for search engines, and a test checks that both are the same.
- `/artists` is for songwriters and bands: what they get, how it works, and `Publish your first 10 songs free`. Its buttons lead to `Artist page`, which signs new people up first. Until they have published a song, it shows the three steps in place of the form. Its two pictures of the app are in `public/pictures/` and show an invented band and song.
- While the app loads for the first time, the pick beats on an empty screen. It takes no extra time.

### Lists of songs and editing

- `Your songs`, `Recent` and `Starred` have a search of their own and can be sorted. Each song shows its picture, chords and key, and can be starred or played at once. Three dots hold the rest. A title is never cut off: it takes two lines, then the place of the buttons, which move below, then smaller letters, and last the whole width of the card. The names of the lists stay on top while scrolling, with a button that leads back to the search.
- **Two ways to add a song:** `Paste a song`, which is open first, and `Start from scratch`. They stand right above `Add from a link` and the box. The second asks which part comes first, `Intro`, `Verse 1`, `Refrain`, `Chorus`, `Interlude`, `Bridge`, `Adlib` or `Outro`, then for its lyrics, and then for the chords of each line, which are shared over the words. A part without words has rows of chords. It becomes a block like those of a pasted song, and the next part is asked for.
- **Building a song from its parts:** a verse and a chorus are typed once. `Add a part` below the last one, or `Add new` below any, offers each part that has lines: `Repeat` adds it as it is, and `New words` keeps its chords under a new name, such as `Verse 2`, or `Verse III` after `Verse II`. The words are typed one line for each line, and each chord goes on the syllable that is sung at the same moment, seen while typing. Lines without words stay. While it is open, the button says `Cancel`. A song has one intro, which can't be repeated. At the end it stays open, to add the next.
- **The order of the song** stands above the parts from the third on, and leads to each. A part can be moved up or down. Each kind of part has a colour at its side.
- **A whole part** also has `Copy bars` and `Delete`. `Copy bars` asks which other part to take them from, those with the same chords first, and goes line by line. Lines that the other part doesn't have stay as they were. Deleting asks first, and the last part can't be deleted.
- While a saved song is changed, `Done` stands on top as well as below, except when a line is open.

## Phase 5: listening

- **Off until asked for.** `Pause when I stop` on Song ready turns it on. While it is on, the player's controls have `Stop listening`. The choice is kept on the device, for songs and sets alike.
- **Pausing:** after two bars of quiet, and at least 3.5 seconds, the song pauses and goes back to where the playing stopped. The player reads `We heard you stop. Ready when you are.` In a group, everyone pauses.
- **When unsure, it plays on.** It learns the background during the countdown and the playing in the first seconds. Without a clear difference between the two it never pauses. Singing counts as playing on.
- **Private:** the microphone is on only while a song plays, and the player shows `Listening`. The sound becomes a loudness number at once, and is never recorded, kept or sent.
- Needs testing outdoors, where voices and wind get in the way.

## Phase 5: tabs

- **Adding:** choose `Tabs` and paste a song with guitar tab, one line for each string, from four strings to eight. A row of chords right above and words right below belong to it. Checking shows the tab as it was pasted, and a line can last longer or shorter. With `Chords` chosen, tab is left out, and the check page says so and offers `Use the tab`.
- **Timing comes from the tab.** Each bar between two bar lines lasts one bar, and a note falls where its column is within the bar. A long tab without bar lines counts 16 columns as a bar. Rhythm that isn't in the spacing can't be known.
- **Tabs view:** the notes, the chords above and the words below slide past a line that stays in place. A struck note is filled, and the word being sung is bold. While counting in, the first notes come towards the line. Best held sideways. With reduced motion the bars stand still and the line moves.
- It opens first for a song with tab, for all of its lines. `Chords` and `Tabs` above the song swap it with the usual views, or in the controls on a small phone or one held sideways. View on Song ready has `Tabs` too, and the choice is remembered.
- A song with tab stays in its key, as its frets can't follow the chords.
- Tab can be published and followed in a group like the rest of a song.

## Later phases, for context only

5. **Licensed songs.**
