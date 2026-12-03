# Cyrus Wakes Up

A two-player phone game for Cyrus's first birthday. One player is Cyrus, fresh out of his nap and set on mischief; the other is his parent, trying to keep him safe and stay sane until his next nap two (in-game) hours later.

The full design lives in the game plan doc: <https://claude.ai/artifact/XYv4jCpKaGU7fAxkWN7Hxu>

## What's here (milestones 1–4)

- Matchmaking: tap **Play** to be paired with anyone waiting, or share a 4-letter party code. **Rematch** swaps roles.
- A greybox apartment with furniture you bump into, and both players moving in real time.
- The round clock: a 30-second tidy-up rush, then 2 in-game hours compressed into 5 real minutes, with Majora's Mask-style banners.
- One context button that relabels itself for whatever is in reach:
  - **Cyrus** opens drawers and cabinets, pulls things down (some break), tastes small things (5-second "Uh-oh!" timer) and climbs furniture (a wobble meter fills; full = he tumbles).
  - **The parent** puts clutter away, closes things, cleans up, fishes things out of Cyrus's mouth, and picks Cyrus up. Pick up is an ability: 8 seconds of carrying, then a 15-second cooldown. Rescuing him off wobbly furniture is free.
- Boo-boos, mess draining morale, and win/lose all driven by gameplay.

## Layout

```
apps/game/
  src/client/     React Three Fiber game client (built to static assets)
  src/worker/     Cloudflare Worker: router, LobbyServer and GameRoomServer Durable Objects
  test/           Server tests running the real Worker in workerd
  wrangler.jsonc  One deploy: static assets + Durable Objects
packages/shared/
  protocol/       Zod schemas for every client↔server message (type-safe both ways)
  game-rules/     Pure rule functions and every tuning number
  apartment/      Room layout shared by client and server
  random/         Seeded random numbers so rounds are replayable
  test-bots/      Scripted and chaos bots for scenario tests
e2e/              Playwright: two emulated phones play against a running game
```

## Develop

Requires Node 22 and pnpm (`corepack enable`).

```sh
pnpm install
pnpm dev          # game at http://localhost:5173 (Worker + Durable Objects run locally)
```

Open it in two browser windows (or two phones on the same Wi-Fi, using the Network URL Vite prints) to play against yourself. WASD / arrow keys move on a laptop.

## Test

```sh
pnpm typecheck    # every package, plus the e2e tests
pnpm lint         # Biome
pnpm test         # rule, scenario, property-based and server tests
pnpm e2e          # two-phone browser test (starts the dev server itself)
```

To change a balance number, edit `packages/shared/src/game-rules/tuning.ts`; the tests use the same values.

## Deploy

Every pull request gets its own preview deployment with isolated game rooms, a link commented on the PR, and the two-phone test run against it. Merging to `main` deploys to production. See `.github/workflows/ci.yml`.

One-time setup in GitHub → Settings → Secrets and variables → Actions:

- Secret `CLOUDFLARE_API_TOKEN`: create at <https://dash.cloudflare.com/profile/api-tokens> with the "Edit Cloudflare Workers" template.
- Secret `CLOUDFLARE_ACCOUNT_ID`: shown on the Workers & Pages overview in the Cloudflare dashboard.
- Variable `PRODUCTION_URL` (optional, after the first deploy): e.g. `https://cyrus-wakes-up.<your-subdomain>.workers.dev`.

Roll back a bad deploy with `pnpm --filter @cyrus/game exec wrangler rollback`.
