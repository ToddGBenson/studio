# Studio

A practice studio for guitar, bass and keys, with drums and percussion: chord voicings, scales, modes and
arpeggios, chord progressions with a backing band, and a step-sequencer drum machine.

It is a static site. There is no server and no account; what a visitor saves is kept in their own browser
(localStorage keys starting `studio.`). The page asks no other site for anything: its two typefaces are served with it.

## Work on it

    npm ci
    npm run dev         # local server with reload
    npm run typecheck   # svelte-check
    npm test            # the everyday tests, under a minute
    npm run test:full   # adds the exhaustive sweeps, about 5 minutes; run before a release
    npm run format      # prettier

## Deploy

    npm ci
    npm run build       # writes dist/

Serve the `dist/` folder from any static host. Paths are relative, so it works at a domain root or in a sub-folder.

- Build command `npm run build`, output folder `dist`, Node 24.
- `dist/_headers` sets the security headers (content security policy, no framing, no referrer) on hosts that read
  that file (Netlify, Cloudflare Pages). On any other host, set the same headers in its own configuration.
- Pages are chosen by the part of the address after `#`, so no rewrite rules are needed.
- `dist/assets/words.js` is the Songwriter's Notebook's pronouncing dictionary (about 0.9 MB). The site loads it from
  its own folder the first time the Notebook is opened; nothing is fetched from anywhere else. Its licence is in
  `THIRD-PARTY-NOTICES.md`, copied to `dist/THIRD-PARTY-NOTICES.txt`.

## Self-host with Docker

The image builds the site and serves it with Caddy, with the same security headers (set in `deploy/Caddyfile`).

**On its own, at studio.toddbenson.net.** Point a DNS record for the address at the machine, and make ports 80 and 443
reachable from the internet. Caddy gets and renews the HTTPS certificate itself.

    docker compose up -d --build

**Behind a reverse proxy or tunnel that already provides HTTPS.** Serves plain HTTP on `127.0.0.1:8080` only;
point the proxy or tunnel at that. Set `STUDIO_PORT` to use another port.

    docker compose -f compose.behind-proxy.yaml up -d --build

To release a new version, pull the code and run the same command again. For another address, set `SITE_ADDRESS`.

## Licence

Studio is licensed under the Apache License, Version 2.0: see `LICENSE`. The fonts and the pronouncing dictionary it
ships have their own licences, listed in `THIRD-PARTY-NOTICES.md`.
