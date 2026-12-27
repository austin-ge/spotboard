# Spotboard

Jump run, winds and live-plane board for Skydive Midwest (C89). One page, no accounts, no database. Shown on a Pi in the hangar and on phones. Live at [spotboard.xyz](https://spotboard.xyz).

## Tech Stack

Next.js 16 (App Router), React 19, TypeScript, Mapbox GL JS, Tailwind CSS 4. Deployed with Docker Compose by Dokploy on a VPS.

## Commands

- `npm run dev` / `npm run build`
- `npm test`, `npm run typecheck`, `npm run lint`

## Structure

- `lib/config.ts`: **all DZ settings** (altitudes, drift, heading mode, tail numbers, landing areas). There is no settings page; edit and deploy.
- `lib/winds/forecast.ts`: fetches Open-Meteo GFS winds, converts sea-level heights to above ground, blends between levels
- `lib/winds/jumprun.ts`: heading, offsets, ground speed, separation
- `lib/surface.ts`, `lib/adsb/`: weather station and plane data
- `components/`: `Board` (page), `panels` (sidebar), `MapView`
- `app/api/`: `winds`, `surface`, `metar`, `aircraft`, `health`, `spot/skydive-midwest`

## Jump run choice

Always 080 or 260, moved sideways for drift, so the climb and descent pattern is predictable for Milwaukee ATC. In strong upper winds the board shows a notice (`strongUpperWindKts`) with the run into the wind beside it. The manager decides; the board never switches by itself.

## Screens

Tailwind's `2xl` styles are the 1080p hangar display, which must fit without scrolling and read from a distance. Smaller sizes are phones and laptops. Map labels are HTML markers in `MapView`, styled in `globals.css`.

## Rules that matter

- Never show missing, old or failed data as calm wind, an empty sky or a current reading. Say it is unavailable.
- `/api/spot/skydive-midwest` is read by the Wind Board (`austin-ge/wind-dashboard`, skydivemidwestwx.com). Keep its path and field names.
- Altitudes are feet above ground, except ADS-B altitudes, which are above sea level. Jump run headings (config, screen, API) are GPS tracks over the ground, magnetic; wind directions and `headingTrueDeg` are true.
- Offset: positive is past the DZ along the heading; cross offset: positive is right of the DZ.
- The jump run line goes on the upwind side of the DZ by the full drift, so the wind helps jumpers back. Never offset it on the assumption that canopies can fly upwind.
- Cover changes to the spot calculation in `tests/winds.test.ts`.

## Data sources

- Winds aloft: Open-Meteo GFS, cached 15 minutes on the server
- Ground wind: WS-5000 station, Pi, Wind Board API (`WEATHER_URL`), then `/api/surface`
- Airport reports: METARs for `METAR_STATIONS` from aviationweather.gov, cached 2 minutes
- Planes: Pi feeder sends Beast TCP (port 30004) to the `readsb` container (`READSB_URL`)

Environment variables are in `.env.example`. `NEXT_PUBLIC_MAPBOX_TOKEN` is a build argument.

## Branches

- `main`: production, auto-deployed by Dokploy on push
- `dev`: staging, auto-deployed by Dokploy on push

## Obsidian Vault

This project is mirrored in the Obsidian vault at `~/Notes/Claude/10 Projects/Spot Board/Spot Board.md`. When significant work is completed (features shipped, deployments, architecture changes), update that note to reflect the current state.

## Session Summaries

When asked to summarize the session, "write it up", or "log this", append a dated entry to `~/Notes/Claude/00 Inbox/Inbox.md` with:
- **Date and project name** as a heading
- What was worked on
- What was completed
- What's still pending or blocked
- Links to relevant files that were created or modified

---

## Skills

When writing React components or pages, use `/vercel-react-best-practices` for performance patterns.
When designing page layouts and UI, use `/frontend-design` for high-quality, polished interfaces.
