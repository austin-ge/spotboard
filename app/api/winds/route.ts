import { NextResponse } from "next/server";
import { getWinds } from "@/lib/winds/forecast";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getWinds());
  } catch (err) {
    console.error("Winds aloft failed:", err);
    return NextResponse.json({ error: "Winds aloft unavailable" }, { status: 502 });
  }
}
