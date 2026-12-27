import { NextResponse } from "next/server";
import { parseStation } from "@/lib/surface";

export const dynamic = "force-dynamic";

const WEATHER_URL = process.env.WEATHER_URL || "https://skydivemidwestwx.com/api/weather";

export async function GET() {
  try {
    const res = await fetch(WEATHER_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) throw new Error(`Weather station returned ${res.status}`);
    const reading = parseStation(await res.json());
    if (!reading) throw new Error("Weather station reading has no wind");
    return NextResponse.json(reading);
  } catch (err) {
    console.error("Surface wind failed:", err);
    return NextResponse.json({ error: "Weather station unavailable" }, { status: 502 });
  }
}
