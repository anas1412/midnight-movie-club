# Midnight Movie Club

A place to watch things together: an old house with a big screen, built with three.js.

Play it at https://midnightmovie.club, or at its first address, https://midnight-movie-club.vercel.app.

## Run

```
npm install
npm run dev
```

Then open http://127.0.0.1:5173.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build into `dist/` |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests |
| `npm run playtest` | Plays the built game in a headless Chrome or Edge |
| `npm run meet` | Three headless browsers meet in a room, share a screen and talk |
| `npm run mutate -- <file>` | Breaks a file on purpose and lists what no test noticed |
| `npm run check` | All of these, before a change goes out |

GitHub runs the same checks on every push to `main` and on every pull request. Vercel builds each push to `main` at once but puts it live only when three of the four jobs in `.github/workflows/check.yml` pass. The fourth, "Tests notice when the new code is broken", only reports. Vercel knows the three by name, so one that is renamed or removed there has to be changed in the Vercel project too, under Build and Deployment, Deployment Checks. The rules for changing the code are in [AGENTS.md](AGENTS.md).

## Phones and tablets

The house needs a keyboard and a mouse. `src/start.ts` looks at the device first: a phone or a tablet gets a note with the link (`src/ui/elsewhere.ts`, about 40 KB), and none of the house is fetched. Who counts as one is in `src/core/handheld.ts`; Windows and ChromeOS never do, so laptops with a touchscreen come in.

## Gramophone channels

The gramophone in the cinema plays the sound of YouTube live streams, without their picture. The list is in [`src/show/channels.json`](src/show/channels.json): one entry per channel, a `name` and a `link` (any YouTube link to the video, or its id). Change it, push, and the next build has the new list.

In the game, walk up to it and press the interact key; left and right change the channel. Everyone in a shared room sees the same channel. A channel that has gone off the air is skipped. While a video or a shared screen is on the big screen, the gramophone is off and its channel cannot be changed; it comes back by itself afterwards.

## The piano

The pieces it plays by itself are listed in [`src/play/songs.ts`](src/play/songs.ts), and each has a sheet in `src/play/songs/`: numbers in fours, being the milliseconds since the note before, the note (60 is middle C), how long it is held in milliseconds, and how hard it is struck out of 100. Use only music that is in the public domain, from an edition that is too. Where the present ones come from is in [`src/play/songs/SOURCES.md`](src/play/songs/SOURCES.md), and the recorded strings in [`src/assets/sounds/SOURCES.md`](src/assets/sounds/SOURCES.md).

## Film and voices

Videos from people's own computers are kept by a Cloudflare Worker of their own, `server/films.js`, in an R2 bucket. It is set up once, from `server/`, on an account with R2 switched on:

1. `npx wrangler r2 bucket create midnight-movie-club-films`
2. `npx wrangler r2 bucket lifecycle add midnight-movie-club-films leftovers --expire-days 2`, for anything the Worker itself loses sight of.
3. `npm run films:deploy`
4. Put the address it prints in `VITE_FILM_SERVER` on Vercel, and deploy the page. Without it the page does not offer videos from the computer.

It holds at most 9 GB at once and refuses more, which keeps it within R2's free 10 GB. A video goes when it ends, or half an hour after the last room that had it on is gone. Locally: `npm run films`, `npm run films:check`, and `VITE_FILM_SERVER=http://127.0.0.1:9001`.

The shared screen and the voices go through [Cloudflare Realtime](https://developers.cloudflare.com/realtime/sfu/): whoever shares sends one copy, and Cloudflare passes it on. `api/studio.mjs` asks it on the players' behalf, and needs two environment variables on Vercel, from an app made in the Cloudflare dashboard under Realtime, Serverless SFU: `REALTIME_APP_ID` and `REALTIME_APP_SECRET`. The first 1,000 GB a month are free, shared with the relay (`api/turn.mjs`); after that Cloudflare charges by the gigabyte.

Without them, or for anyone who cannot get in, browsers link to each other directly, as chat and movement always do. `src/net/session.ts` decides that pair by pair, and `src/net/studio.ts` is the browser's side of the studio.

## Signing in

Nobody steps inside without signing in with Google or Discord, on the name plate at the front door; an invite link waits until they have. The plate then shows the name of their account, or the nickname they write over it, until they sign out, and they have an id that stays the same on every device. `api/auth/[step].mjs` does it, and any other function in `api/` can ask `whoIs(req)` from `api/_user.mjs`: it answers `{ id, name }`, where the id looks like `google:123` or `discord:123`, or `null` for a guest. The id is for the server; never show it to other players.

The answer lives for 30 days in a signed cookie that scripts cannot read. The email address is never asked for. The only thing kept on a server is the wardrobe, below. The same person signing in through Google and through Discord is two users.

A button shows only for a service that has its keys. Where neither has any, as in `npm run dev`, the plate takes a typed name instead. When the server does not answer, the plate says so, nobody gets in, and the page asks again by itself until it does.

The page keeps the front door. The broker, `server/worker.js`, keeps the rooms: `api/auth/me` gives whoever has signed in a pass signed with `ROOM_PASS_SECRET`, good for seven days, and the broker turns away anyone without one. It does so only once it has the same secret, so set it in this order, or nobody gets into a room:

1. Put `ROOM_PASS_SECRET`, a long random string, on Vercel and redeploy the page.
2. Deploy the broker, then give it the same string: `npx wrangler secret put ROOM_PASS_SECRET`, from `server/`.

To stop checking, take it away again with `npx wrangler secret delete ROOM_PASS_SECRET`. The broker's own check, `server/check.mjs`, brings no pass and works only against a broker without the secret. On Vercel:

| Variable | Where it comes from |
|---|---|
| `SIGN_IN_SECRET` | Any long random string. Changing it signs everybody out |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | [Google Cloud console](https://console.cloud.google.com/auth/clients), a client of the type Web application |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | [Discord developer portal](https://discord.com/developers/applications), under OAuth2 |

Both services want the exact addresses they may send people back to: `https://www.midnightmovie.club/api/auth/google` and `https://midnight-movie-club.vercel.app/api/auth/google`, and the same two ending in `/discord` for Discord. Preview deployments offer no sign-in. With `npx vercel dev`, add `http://localhost:3000/api/auth/google` and `/discord`.

## The wardrobe

What a player wears, the guest they last came as and their nickname follow their account to any browser. The page asks `api/wardrobe.mjs`, which knows them by their cookie, and that asks a Cloudflare Worker of its own, `server/wardrobe.js`, which keeps it in a D1 database. It is set up once, from `server/`:

1. `npx wrangler d1 create midnight-movie-club-wardrobe`, and put the id it prints in `wardrobe.jsonc`.
2. `npm run wardrobe:tables`, then `npm run wardrobe:deploy`.
3. `npx wrangler secret put WARDROBE_SECRET -c wardrobe.jsonc`, a long random string.
4. On Vercel, put the same string in `WARDROBE_SECRET` and the address from step 2 in `WARDROBE_SERVER`, and redeploy.

Without them, or when the database does not answer, clothes stay in the browser as they did before, and go to the account the next time it can be reached.

- The first time someone signs in, their account takes over the clothes in the browser. After that the account wins, except for clothes it has not been told of yet.
- A browser knows whose clothes it keeps. When somebody else signs in, they start with their own.
- Clothes are kept by name, such as `{"hat":"Bowler"}`, so the lists in `src/characters/wardrobe.ts` can grow and change order. A name must not change once it is in the game; `tests/closet.test.ts` holds them all.
- A new guest has to be added to `api/wardrobe.mjs` as well.
- The catalogue at the mirror prints a picture of every piece from `public/catalogue`. After adding or changing a guest or anything to wear, give a new piece its type and colour in `src/characters/catalogue.ts` and run `npm run catalogue`, or `npm run catalogue hat bear` for some of them; it needs Chrome or Edge.
- To make the wardrobe forget someone: `npx wrangler d1 execute midnight-movie-club-wardrobe -c wardrobe.jsonc --remote --command "DELETE FROM people WHERE id = (SELECT person FROM doors WHERE door = 'google:123')"`.
- To go back to an earlier moment of the last 7 days: `npx wrangler d1 time-travel restore midnight-movie-club-wardrobe -c wardrobe.jsonc --timestamp=...`.

## Coins

Whoever is signed in earns one to three coins for each minute in a public room, drawn afresh on the server every minute (`server/wages.js`: 50% one, 35% two, 15% three), up to 200 a day (days begin at midnight GMT+1, which is 23:00 UTC, all year: `dayOf` in `server/limits.js`), alone or not, and sees them in the top right corner. Private rooms earn nothing. They cannot be bought.

They are spent in the spider's shop, "The Spider & the Fly", which fills the end of the reading nook in the parlour. It has no doors: she is always there. It sells four whole outfits (`OUTFITS`) and single pieces (`SINGLES`), which anybody may try on. An outfit includes the pieces that belong to it. The prices are in `server/pieces.js`, which the page and the Worker share, and only the Worker's count: it takes the coins and writes down the owner in one step, in the table `bought`. What somebody has left is what they earned (`purses.coins`) minus what they paid (`bought.paid`). Something new to sell needs a price there, its place in `src/characters/pieces.ts` (and in `src/characters/wardrobe.ts` if it can be worn by itself), a line for the shopkeeper in `src/play/counter.ts` and its pictures; deploy the Worker as well.

Every game in the games room is for coins, 1 to 50 at a time (at roulette that is for each spot, on as many spots as you like), and for those who are signed in and say they are 18 or older. Anybody else can sit down and watch, and the table says what is missing. The chips on a table only stand for coins. Two players put in the same stake, and the winner takes both; at most 100 coins a day (`MOST_FROM_ONE`) can be won from the same person, kept in `pairs`. If the server does not answer, the table says so and tries again; nothing is dealt without it. The server deals and spins: `server/tables.js` is a Durable Object for each table (room and game) that plays by the same rules as the page (`src/play/cards.ts`, `wheel.ts`, `legs.ts` and `chessmatch.ts`) with cards and numbers from the Worker's own random source, and never sends the card that lies face down. A bet is written to `wagers` as the cards come out or the ball rolls, and at the end it becomes that day's result in `tallies`, once, even if the Worker stops in between. What somebody has is therefore `purses.coins` minus `bought.paid`, plus `tallies.net`, minus the open `wagers` (`HELD` in `server/holds.js`: use nothing else). There is no limit to what somebody can lose in a day, but nobody can bet more than they have. Whoever is silent for a minute has their hand stood, or their game lost, and their chair freed; if both chess players fall silent, their game is called off and both keep their bet. The chess clock runs on the server. Alone at darts or chess nothing is staked and the server is not asked; at the board the page's own engine (`src/play/chesshouse.ts`) moves the other side in a worker. A cron sweeps the old `pairs` away each night, and what is left of the free chips there once were, under doors that begin with `chips:`. A new game needs its rules in `server/games/` and its moves in `server/plays.js`. The dart itself is thrown on the page and only counted by the server, so a doctored browser could aim perfectly; the limits keep what that is worth small. The room's host only passes on who sits where and that something changed; every page then asks the server.

The page tells `api/coins.mjs` every two minutes which public room it is in. That asks a Cloudflare Worker of its own, `server/coins.js`, which asks the broker whether the room is really on the list, counts the time by its own clock, and keeps the coins in a D1 database. One person earns once, however many pages they have open. The server knows that the room is public, not that the player is truly in it. `vercel.json` keeps `api/coins.mjs` in Frankfurt, because the database is in Eastern Europe and a table opens near whoever asks for it first. It is set up once, from `server/`:

1. `npm run deploy`: the broker has to know the question first.
2. `npx wrangler d1 create midnight-movie-club-coins`, and put the id it prints in `coins.jsonc`.
3. `npm run coins:tables`, then `npm run coins:deploy`.
4. `npx wrangler secret put COINS_SECRET -c coins.jsonc`, a long random string.
5. On Vercel, put the same string in `COINS_SECRET` and the address from step 3 in `COINS_SERVER`, and redeploy.

Until then the page shows no coins. To make it forget someone: `npx wrangler d1 execute midnight-movie-club-coins -c coins.jsonc --remote --command "DELETE FROM purses WHERE door = 'google:123'; DELETE FROM bought WHERE door = 'google:123'; DELETE FROM wagers WHERE door = 'google:123'; DELETE FROM tallies WHERE door = 'google:123'; DELETE FROM grown WHERE door = 'google:123'; DELETE FROM pairs WHERE a = 'google:123' OR b = 'google:123'"`.

## Feedback

The Esc menu has "Send feedback": words, up to three pictures, and an email address if the player wants an answer. The page makes the pictures small enough to send, which also takes out where and when a photo was taken. [`api/feedback.mjs`](api/feedback.mjs) sends it all as one email through [Resend](https://resend.com), and keeps nothing itself. Answering that email answers the player, if they left an address.

It needs two environment variables on Vercel:

- `RESEND_API_KEY`, from a free Resend account (100 emails a day, 3,000 a month).
- `FEEDBACK_TO`, the address that gets the feedback. Until a domain is verified with Resend, this has to be the address of the Resend account itself.

`FEEDBACK_FROM` is optional, once a domain is verified: for example `Midnight Movie Club <feedback@midnightmovie.club>`. Without the first two, the menu does not offer feedback. It takes five an hour from one address and sixty in all, counted by each running copy of the function, so it slows a flood down rather than ruling it out.

`npm run dev` does not run `api/`, so there the menu does not offer it.

## Public and private rooms

A room is private unless its host opens it as a public one: only those with its code or the invite link can come in. A public room is also on the board in the hall, between the telephone and the guest book, with its host's name and line, how many are in it and whether a film is on. The host can change it at any time, in the guest book or in the Esc menu, and can close the room for everyone in the same places. A host who only leaves hands the room to the next guest, and nobody else notices (see below). Making a room private takes it off the list; whoever already has the code can still use it.

The button beside "Copy invite" in the Esc menu gives the room a new code, for when the old one got into the wrong hands. Everybody inside stays, and their links, voices and film go on: the host's page opens a second address at the broker and tells the others (`moved`). It keeps the last three old addresses, and lets in through them only a guest who was in the room before and lost the line; anybody else is told that the invite no longer works. `session.code` is the code of the moment. `session.room`, the first one, stays the same for as long as the room lives: the coin tables and the visit counts go by it.

Everything in a room goes through the host's page, so everybody else must be able to take over in an instant (`src/net/session.ts`). The host keeps them all in a line (`line`): first whoever has been connected longest, last whoever came back after losing the line or gave the room away. And every two guests keep a silent connection open between them. Whoever leaves says so to everybody (`leave`), not only to the host, so however many go at the same moment, those who stay know who is left, and the first of them in the line becomes the host there and then. The others move over to the connection that is already open (`follow`, answered by `welcome`). The same happens when the host gives the room away (`handover`). Only then does the new host ask the broker for the room's name, which newcomers need and the people inside do not. Voices, clothes, games, the shared film's clock, the lock and the list of who is kept out carry on. A host who gives the room away stays on the same connection, now as a guest.

A host who says nothing any more is given up after 4 seconds if the connection itself is broken, and after 8 if only the page is silent, and only when the guests agree: each asks the next in line, and one who still hears the host says so (`still`). Then whoever lost them walks back in by the room's name, as does anybody without a connection to the next host (`src/net/rejoin.ts`). When the host goes, the guests also ask each other who is there (`lost`, answered by `here`), and pass over anybody who says nothing for a second and a half. If the old host turns out to be alive and alone, the new one tells them (`taken`) and they come back in as a guest. A guest whose line breaks without a goodbye stays in sight for 6 seconds, which is enough to come back unseen.

The host of a public room can write one line of up to 40 letters about it, in the guest book ("Say what is on"). It stands under their name on the board, and the next host keeps it.

The host can remove a guest: the cross beside their name in the Esc menu. They cannot come back into that room until the host lets them in again in the guest book ("Kept out"), or the room closes. Somebody you are playing for coins can only be removed once the game is over. Each account is known by a mark: the pass from `api/auth/me` carries a signed code of the account, and `server/worker.js` gives the host a hash of that code and the room with every knock, so a refresh or another name does not help, and two hosts cannot compare their guests. A knock whose pass says nothing about an account is refused in a room that keeps somebody out. The list goes to everybody in the room, so that it holds under the next host. On the public broker, or with a broker without `ROOM_PASS_SECRET`, there is no mark and only the open page is known: whoever refreshes can come back.

The board shows six rooms at a time, the fullest first, and finds a room by its host's name. A host's own room is on it as soon as the list has it, and gone as soon as they close it. For other people's rooms the page asks every five seconds while the player stands close to the board, every thirty while they are elsewhere in the hall, and not at all anywhere else. The broker sends one page of it, and leaves out rooms that are full or run another version.

The list is kept by the broker, `server/worker.js`, and nowhere else: a room is on it only while its host is connected, and only that host can put it there. The page works without it, so after a change to the Worker, deploy it first (`npm run deploy` in `server/`) and the page second.

## Limits

Each is per network (an IPv4 address, or an IPv6 /64) and per minute, and is counted under a hash of the address.

| Where | What | Most |
|---|---|---|
| `server/worker.js` | Connections to the broker | 120 |
| | Rooms opened | 30 |
| | Knocks at rooms by their code, right or wrong | 60 |
| | Looks at the list of public rooms | 120 |
| | Notices from hosts to the list | 60, and 5 rooms listed at once |
| `api/turn.mjs` | Relay passes | 30 |
| `api/studio.mjs` | Requests to the studio | 600 |

In a room, a guest can send 10 chat messages in 10 seconds, and the host passes on at most 15 from anyone, and 600 messages of all kinds.

The counts in `api/` are kept by each running copy of a function, so they slow a flood down and do not stop one spread over many copies. For that, add a rate limit on `/api/` in the Vercel dashboard, under Firewall; the free plan has room for one such rule.

## Visits

How many people come, how long they stay and what they do is counted by a Cloudflare Worker of its own, `server/visits.js`, which keeps the numbers in its database. The page tells it when somebody opens the game, every five minutes after that, when they enter or leave a room, and when they go. It is set up once, from `server/`:

1. `npm run visits:deploy`
2. `npx wrangler secret put STATS_KEY -c visits.jsonc`, and give it a long random key (16 characters at least; `openssl rand -hex 24` makes one). Without it nobody can see the numbers.
3. Put the address the first step prints in `VITE_VISITS_SERVER` on Vercel, and deploy the page. Without it the page counts nothing.

To see the numbers, open https://stats.midnightmovie.club, which shows that address under its own name by the route in `vercel.json`, and enter the key. It shows who is there now, people a day, a week and a month, who came back, hours in the house, rooms, and what people spend their time on.

- Whoever is signed in is one person on any device, and is listed by the name of the account, with the days they came, when they were last there, their time in the house and what they do most. For this `api/auth/me` gives them a pass signed with `VISIT_PASS_SECRET`: put the same long random string on Vercel and on the Worker (`npx wrangler secret put VISIT_PASS_SECRET -c visits.jsonc`). Without it, or with a pass that is not right, they are counted as below.
- Anyone else is a keyed hash of network address and browser, so the same person on another network or browser is counted again, and two people with the same browser on one network count as one. Somebody new who then signs in is counted once.
- The address, the browser, the room code and the sign-in id themselves are never stored. What is kept is described in `public/privacy.html`: change it with this.
- A goodbye can get lost; whoever has been silent for 11 minutes is counted as gone.
- Numbers are kept for 400 days. Days begin at midnight UTC.
- It stops counting for the day at about 40,000 database writes, and the page says so, because the free plan's 100,000 a day are shared with the server that lets people into rooms.

Locally: `npm run visits`, `npm run visits:check -- --write`, and `VITE_VISITS_SERVER=http://127.0.0.1:9002`. For the live one: `STATS_KEY=... npm run visits:check -- <address> --origin=https://www.midnightmovie.club`.

## Layout

| Folder | Contents |
|---|---|
| `src/core` | Engine loop, state machine, input, keyboard layout, settings, audio, fullscreen |
| `src/render` | Renderer, lighting, post-processing, generated textures and materials |
| `src/world` | The room, its props, layout and colliders |
| `src/characters` | Rig, generated body, fur, clothes, animation, and the cast |
| `src/player` | Movement, camera, seats |
| `src/show` | Screen, projector beam, built-in reel, theatre mode |
| `src/ui` | Interface |
| `docs` | Audit, art direction, glitch checklist |
| `legacy` | The single-file prototype, for reference |

All models and textures are generated in code. No downloaded assets.
