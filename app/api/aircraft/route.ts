import { NextResponse } from "next/server";
import { CONFIG, DZ, JUMP_PLANES } from "@/lib/config";
import { isOnJumpRun } from "@/lib/adsb/flight";
import { tailNumberToHex } from "@/lib/adsb/nnumber";
import type { AircraftData, AircraftPosition, JumpRunSpeed, ReadsbResponse } from "@/lib/adsb/types";
import { distanceMiles } from "@/lib/geo";
import { recentWinds } from "@/lib/winds/forecast";
import { computeJumpRun } from "@/lib/winds/jumprun";

export const dynamic = "force-dynamic";

const READSB_URL = process.env.READSB_URL || "http://localhost:8078";
const NEARBY_DEG = 0.5; // ~30 nm north-south
const MAX_POSITION_AGE_SEC = 60;
const MAX_FEED_AGE_SEC = 30;

const tailByHex = new Map(JUMP_PLANES.map((tail) => [tailNumberToHex(tail), tail]));

/** Kept while the server runs; a display polling the board keeps it up to date */
let lastJumpRun: JumpRunSpeed | null = null;

export async function GET() {
  let data: ReadsbResponse;
  try {
    const res = await fetch(`${READSB_URL}/data/aircraft.json`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) throw new Error(`readsb returned ${res.status}`);
    data = await res.json();
    // readsb can keep serving an old file after it stops updating
    if (!(Date.now() / 1000 - data.now <= MAX_FEED_AGE_SEC)) throw new Error("readsb data is old");
  } catch (err) {
    console.error("Plane tracking failed:", err);
    return NextResponse.json({ error: "Plane tracking unavailable" }, { status: 502 });
  }

  const winds = recentWinds();
  const jumpRun = winds && computeJumpRun(winds.layers, CONFIG);

  const aircraft: AircraftPosition[] = [];
  for (const ac of data.aircraft) {
    if (ac.lat == null || ac.lon == null) continue;
    if ((ac.seen_pos ?? 0) > MAX_POSITION_AGE_SEC) continue;
    const hex = ac.hex.toLowerCase();
    const isJumpPlane = tailByHex.has(hex);
    const nearby =
      Math.abs(ac.lat - DZ.lat) < NEARBY_DEG && Math.abs(ac.lon - DZ.lon) < NEARBY_DEG;
    if (!isJumpPlane && !nearby) continue;
    const position: AircraftPosition = {
      hex,
      tailNumber: tailByHex.get(hex),
      lat: ac.lat,
      lon: ac.lon,
      altitudeFt: typeof ac.alt_baro === "number" ? ac.alt_baro : null,
      groundSpeedKts: ac.gs ?? null,
      trackDeg: ac.track ?? null,
      verticalRateFpm: ac.baro_rate ?? null,
      isJumpPlane,
      onJumpRun: false,
    };
    aircraft.push(position);

    const miles = distanceMiles([ac.lon, ac.lat], [DZ.lon, DZ.lat]);
    if (isJumpPlane && jumpRun && isOnJumpRun(position, miles, jumpRun, CONFIG)) {
      position.onJumpRun = true;
      lastJumpRun = {
        tailNumber: tailByHex.get(hex)!,
        actualKts: Math.round(position.groundSpeedKts!),
        predictedKts: jumpRun.groundSpeedKts,
        at: Date.now(),
      };
    }
  }
  return NextResponse.json({ aircraft, lastJumpRun } satisfies AircraftData);
}
