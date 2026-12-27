# Spotboard

Jump run, winds and live planes for Skydive Midwest. Live at [spotboard.xyz](https://spotboard.xyz).

## Change a setting

Edit `lib/config.ts` (altitudes, drift, heading, tail numbers, landing areas) and push to `main`. Dokploy deploys it.

## Run locally

1. `npm install`
2. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_MAPBOX_TOKEN`
3. `npm run dev`

Winds and the weather station work without setup. Planes need `READSB_URL`.

See `CLAUDE.md` for how it fits together.
