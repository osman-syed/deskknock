# DeskKnock team relay

The relay lets teammates on different office networks (or at home) see and knock each other. It runs on a free Cloudflare account, only forwards end-to-end-encrypted messages, and stores nothing.

## 1. Deploy (once)

```bash
cd ~/Projects/deskknock
npm --prefix relay install
npx --prefix relay wrangler login        # opens the browser; log in to your Cloudflare account
npm run relay:deploy
```

The deploy prints the relay address, for example `https://deskknock-relay.<your-subdomain>.workers.dev`.

## 2. Create the team code (once)

```bash
node scripts/make-team.mjs wss://deskknock-relay.<your-subdomain>.workers.dev/ws
```

This writes `team.json` (relay address + a random team secret) in the repo root. It is gitignored — never commit it or share it outside the team. Every installer built from this folder contains it.

## 3. Check every office network (before rolling out)

On one laptop on **each** office network (wired, each Wi-Fi), and once from home:

```bash
curl -sS https://deskknock-relay.<your-subdomain>.workers.dev/health
```

It must print `ok`. If any network prints an error or hangs, that network blocks the relay — don't roll out yet.

## Rotating the team code

If an installer leaks outside the team: run `node scripts/make-team.mjs <same wss url> --force`, rebuild (`npm run dist`) and reinstall on every laptop. Old installers can no longer join.

## Free tier

Cloudflare's free plan covers a small team comfortably: the relay uses one Durable Object per team with WebSocket hibernation (idle connections cost nothing), and each knock is a handful of tiny messages. Check usage any time in the Cloudflare dashboard → Workers & Pages → deskknock-relay.
