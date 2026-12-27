import { NextResponse } from "next/server";
import { METAR_STATIONS } from "@/lib/config";
import { parseMetar, type Metar } from "@/lib/metar";

export const dynamic = "force-dynamic";

const CACHE_MS = 2 * 60 * 1000;
const URL =
  "https://aviationweather.gov/api/data/metar?format=json&ids=" +
  METAR_STATIONS.map((s) => s.id).join(",");

let cached: { metars: Metar[]; at: number } | null = null;

export async function GET() {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    try {
      const res = await fetch(URL, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`aviationweather.gov returned ${res.status}`);
      const reports: Record<string, unknown>[] = res.status === 204 ? [] : await res.json();
      cached = { metars: reports.map(parseMetar).filter((m) => m !== null), at: Date.now() };
    } catch (err) {
      console.error("METARs failed:", err);
      return NextResponse.json({ error: "METARs unavailable" }, { status: 502 });
    }
  }
  return NextResponse.json({ metars: cached.metars });
}
