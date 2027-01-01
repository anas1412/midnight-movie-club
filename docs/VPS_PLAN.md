# Moving to a VPS

On hold since January 1, 2027: the site stays on Vercel until the club has real visitors. Nothing below has been built. Check prices, limits and addresses again before starting.

The website would move from Vercel to our own Fedora server as two separate copies: live on midnightmovie.club and staging on staging.midnightmovie.club. Rooms, films, coins, wardrobes and visitor numbers stay on Cloudflare, so no player data moves. Vercel stays ready as the way back for two weeks.

This repository is public, so the server's address, login and everything else that runs on it are left out here.

## The setup

| | Live | Staging |
|---|---|---|
| Address | www.midnightmovie.club, with the bare name redirecting to it | staging.midnightmovie.club, behind a password |
| On the server | Its own container, with the live keys | Its own container, with the same code and its own keys |
| At Cloudflare | The Workers and databases of today | Its own rooms, films, coins and wardrobe Workers, with empty databases |

Caddy stands in front of both containers and looks after the certificates. www stays the main address: changing it would sign everyone out and lose what their browsers keep.

## Gaps, and what fills them

| What is missing | What fills it |
|---|---|
| Vercel runs the functions in `api/`, and the server has no Node | One small Node server in a container serves `dist/` and runs the same functions. It has to offer what they use of Vercel: `req.query`, `req.body`, `res.status`, `res.json`, `res.redirect`, clean addresses and the long cache for `/assets/` |
| No build tools on the server | GitHub builds the container after the checks pass, and the server fetches it. GitHub needs no key to the server |
| The `VITE_` addresses are fixed when the page is built | Two builds of the same commit, one with the live addresses and one with the staging ones |
| Every push to main goes live | A push goes to staging. Live changes only on a release, and gets the commit that was seen on staging |
| Staging could spend real coins | Staging has its own Workers. It counts no visits and sends no feedback email |
| Live films may take 9 GB of R2's free 10 GB | Staging films are capped at 0.5 GB |
| Anyone, and search engines, could find staging | A password, and a header that asks not to be indexed |
| Sign-in only accepts the addresses in `HOMES` | Add staging to `api/auth/[step].mjs`, to `ALLOWED_ORIGINS` of the staging Workers, and to the return addresses at Google and Discord |
| Secrets on Vercel may be write-only | See which can be read and replace the others. The Workers accept the old and the new secret during the switch, so nobody is locked out |
| stats.midnightmovie.club goes through `vercel.json` | Caddy forwards it to the visits Worker |
| Old midnight-movie-club.vercel.app links | That address redirects to www.midnightmovie.club and keeps the room code |
| `public/privacy.html` names Vercel as the host | Change it on the day of the switch. Caddy keeps no visitor log |
| Nobody notices when the server is down | A free uptime monitor that sends an email. Containers restart by themselves |
| A busy game could slow down the rest of the server | Each container is limited to 1 CPU and 512 MB of memory |

## Steps

1. Prepare the code: the Node server, the container file, the GitHub build and the staging address. Vercel keeps running from the same code.
2. Create the four staging Workers, with their own databases and secrets.
3. Set up the server: a user without admin rights for the game, two containers that listen only on the server itself, and a Caddy file for staging.
4. Open staging. Add its DNS record and return addresses, then check sign-in, two players in a room, a film, a coin, a bet and an outfit, and that live data did not change.
5. Switch live. Lower the TTL of the DNS records to 300 at least an hour before. Start the live container and test it on the server, change the records, then load the live Caddy file. Some visitors may see certificate warnings for a few minutes.
6. Watch for two weeks. After that Vercel keeps only the redirect for old links.

## DNS

| When | Name | Change |
|---|---|---|
| Now, also while on Vercel | bare name | Delete the leftover AAAA record. It points to the domain seller and not to Vercel, and could block the new certificate |
| Step 4 | staging | Add an A record to the server |
| Step 5 | bare name | Point the A record at the server |
| Step 5 | www, stats | Replace the CNAME with an A record to the server |

Leave the MX and SPF records alone: they carry the contact address.

## Going back

- A bad release: start the previous container again. Podman does it by itself when a new one fails to start.
- The server fails: point the DNS records back at Vercel, for as long as it is kept.
- Player data needs nothing, because both hosts use the same Cloudflare databases.

## What it costs us

- One machine in Europe instead of a worldwide network, so the game loads more slowly far away.
- Vercel's protection against floods. Cloudflare could stand in front of the server instead, once the domain's DNS moves there.
- Security updates and reboots become our own work.

In return there is a real staging site, and no monthly limit of 100 GB from Vercel's free plan.
