# Who Said It?

A Jackbox-style party game. A quote from Friends shows on the TV, and everyone taps which of the six main characters said it on their phone.

Handed over from a Claude chat on Dec 24, 2026.

## Start here: phones can't connect

The server runs fine on the laptop, but "the mobile isn't working".

**Likely cause, found Dec 25:** the laptop runs Windows 10, and its Wi-Fi (`SpectrumSetup-7C`) is marked **Public**. Windows Firewall is on for all profiles, with no rule letting Node or port 3000 through, so phones are blocked. The fix is an inbound rule for TCP 3000 from the local subnet, added from an admin PowerShell. Not yet confirmed with a real phone.

If that doesn't fix it:

1. Find out the laptop's OS and what the phone shows: endless loading, an error, or a broken join page.
2. Run the server and scan the QR code on `/host` with a phone.
3. Look for `A device at <ip> reached the join page.` in the server log. **Phone can't connect?** on the host page reports the same thing.
   - **Not logged:** the phone isn't reaching the server. Check, in order: same Wi-Fi (not guest or mobile data), laptop firewall blocking Node, VPN, wrong address (virtual adapter or WSL).
   - **Logged:** the network is fine. Debug `play.html` or its `/events/player` stream.
4. If the router blocks devices from reaching each other, put the laptop and phones on one phone's hotspot.

Don't reach for a Cloudflare quick tunnel: they don't support server-sent events, which this game uses for live updates.

## Context

- The user is at his in-laws' house and we've been aiming to play tonight, so favor quick, low-risk fixes.
- The idea came from his mother-in-law, who has wanted a TV and movie quotes game and loves Friends.
- He's a software engineer with 6+ years in JavaScript (React, Node, Express). He's new to Python and wants to learn it.
- He has a laptop and a Raspberry Pi 3 with him. The game runs on the laptop for now. Moving it to the Pi is optional.
- He asked for an easy way to join that doesn't involve typing an IP address. That's why there's a QR code.

## Run it

```bash
node friends.mjs   # only if friends.json is missing or needs refreshing; overwrites it
node server.mjs    # Node 18+, no npm install; PORT defaults to 3000
```

Host screen: `http://localhost:3000/host`. Players use `/` on the laptop's network address.

## Files

| File | What it does |
|---|---|
| `server.mjs` | Game state, scoring, HTTP routes, and live updates |
| `host.html` | TV screen: QR code, lobby, question, scoreboard, host controls |
| `play.html` | Phone screen: join form, answer buttons, results |
| `friends.mjs` | Downloads quotes into `friends.json` |
| `friends.json` | `[{ "text": "...", "answer": "Phoebe" }]` |
| `*.jpg`, `friendsLogo.png` | Character photos and the logo, served at `/img/<file>` |

## How it works

- Phases go `lobby` → `question` ⇄ `reveal` → `final`, then back to `lobby`. Everything is in memory, so a restart clears the game.
- The server sends state over server-sent events. Clients send actions with POST: `/api/join`, `/api/answer`, `/api/host`.
- A right answer scores 500, plus up to 500 for speed. A round ends when every connected player has answered or time runs out.
- Answer buttons come from the unique `answer` values in `friends.json`, so swapping that file makes a version for another show.
- A player's secret ID is kept in `localStorage`, so a locked or refreshed phone comes back with its score. Rejoining under a disconnected player's name also works.

Keep these when making changes:

- **The answer never leaves the server before `reveal`.** The same goes for whether a player got it right.
- **When someone answers, only their phone and the host screen update.** Redrawing the other phones could swallow a tap.
- A character's photo is the image named after them in any case, or a nickname in `NICKNAMES` (`pheebs.jpg` is Phoebe). Any image with "logo" in its name is the logo. Some `.jpg` files are really WebP or AVIF, so the server sets the type from the file's bytes. `Joey.jpg` is AVIF, which iPhones before iOS 16 can't show; his button then shows just his name.
- **No dependencies.** The QR encoder is hand-written in `host.html` for this reason.

## Quote source

`https://quotes.jepcd.com/quotes/10?show=Friends&short=true` returns up to 10 random quotes, with no key. Docs: https://github.com/jepcd/tv-quotes-api

The user found that `text` starts with the speaker's name (`"Phoebe: Blah blah"`), which gives away the answer. `friends.mjs` strips that prefix and logs anything that doesn't match. A second speaker's name in the middle of a line can still leak through, so the list needs a skim.

Backup source: the full Friends transcripts as JSON at https://github.com/emorynlp/character-mining

## Tested so far

- **Passed with three simulated phones and placeholder quotes:** joining, duplicate names, scoring, skipping, refreshing mid-round, a player dropping out, timeouts, final scores, and removing a player.
- **QR codes:** decoded correctly in software for a range of addresses.
- **Not tested by Claude:** real phones, the real `friends.json`, `friends.mjs` against the live API, or the Pi.

## Known rough edges

- `/host` has no password, so anyone on the Wi-Fi who opens it can control the game.
- Skipping a quote keeps the same round number, so a tap sent at that exact moment could count toward the new quote.

## Ideas for later

- "Name that title" with mixed movie and TV quotes (the `popular-movie-quotes` npm package is a starting point)
- "Finish the quote", where players write fake endings and vote
- "Act it out", where one player performs the line
- "Which season?", using the transcript data
