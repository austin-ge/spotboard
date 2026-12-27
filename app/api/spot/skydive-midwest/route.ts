import { NextResponse } from "next/server";
import { DZ } from "@/lib/config";
import { getWinds } from "@/lib/winds/forecast";

export const dynamic = "force-dynamic";

/** Public. The Wind Board (austin-ge/wind-dashboard) reads this: keep the path and field names. */
export async function GET() {
  try {
    const { layers, jumpRun, fetchedAt } = await getWinds();
    return NextResponse.json({
      dropzone: { name: DZ.name, slug: DZ.slug, lat: DZ.lat, lon: DZ.lon },
      spot: jumpRun,
      winds: layers,
      fetchedAt,
    });
  } catch (err) {
    console.error("Spot failed:", err);
    return NextResponse.json({ error: "Winds aloft unavailable" }, { status: 502 });
  }
}
