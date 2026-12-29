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

GitHub runs the same checks on every push to `main` and on every pull request. The rules for changing the code are in [AGENTS.md](AGENTS.md).

## Television channels

The set in the corner plays YouTube live streams. The list is in [`src/show/channels.json`](src/show/channels.json): one entry per channel, a `name` and a `link` (any YouTube link to the video, or its id). Change it, push, and the next build has the new list.

In the game, walk up to the set and press the interact key; left and right turn the knobs. Everyone in a shared room sees the same channel. A channel that has gone off the air is skipped.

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

Guests can play without an account. Whoever signs in with Google or Discord at the front door gets their name written on the plate, if it is still empty, and an id that stays the same on every device. `api/auth/[step].mjs` does it, and any other function in `api/` can ask `whoIs(req)` from `api/_user.mjs`: it answers `{ id, name }`, where the id looks like `google:123` or `discord:123`, or `null` for a guest. The id is for the server; never show it to other players.

There is no database. The answer lives for 30 days in a signed cookie that scripts cannot read. The email address is never asked for, and nothing Google or Discord hands over is kept. The same person signing in through Google and through Discord is two users.

A button shows only for a service that has its keys. On Vercel:

| Variable | Where it comes from |
|---|---|
| `SIGN_IN_SECRET` | Any long random string. Changing it signs everybody out |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | [Google Cloud console](https://console.cloud.google.com/auth/clients), a client of the type Web application |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | [Discord developer portal](https://discord.com/developers/applications), under OAuth2 |

Both services want the exact addresses they may send people back to: `https://www.midnightmovie.club/api/auth/google` and `https://midnight-movie-club.vercel.app/api/auth/google`, and the same two ending in `/discord` for Discord. Preview deployments offer no sign-in. With `npx vercel dev`, add `http://localhost:3000/api/auth/google` and `/discord`.

## Visitors

When someone enters or leaves a room, the page tells [`api/visit.mjs`](api/visit.mjs), which writes one line to Vercel's runtime log: an id, the room code, join or leave. The id is a keyed hash of IP address + User-Agent (the address itself is never logged), so it names a browser on a network, not a person; the same person on another network or browser is someone new. Needs a `VISITOR_SALT` environment variable on Vercel (any long random string; changing it resets everyone's ids).

Nothing is stored on the server and nothing is served. The list is built on your own computer:

```
npx vercel login && npx vercel link   # once
npm run visitors                      # fetch the last hour, update data/, print who is back
npm run visitors -- --watch           # the same every 10 minutes
npm run visitors -- --report          # just print what is already saved
```

**Vercel's free plan keeps runtime logs for one hour**, so run it at least that often (`--watch`, or cron every 30 minutes); visits in a gap are lost. It writes `data/visits.jsonl` (every event) and `data/visitors.json` (first and last seen, visits, minutes, rooms, who is inside now), both ignored by git. Being back after 30 minutes or more counts as a new visit. A leave is sent when the page closes and can be missed; someone with no leave is counted as gone after 30 minutes.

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
