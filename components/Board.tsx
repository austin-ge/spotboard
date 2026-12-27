"use client";

import { useMemo, useState } from "react";
import MapView from "@/components/MapView";
import { JumpPlanes, JumpRun, SurfaceWindCard, WindsAloft, WindsStatus } from "@/components/panels";
import type { AircraftData } from "@/lib/adsb/types";
import { CONFIG, DZ } from "@/lib/config";
import { usePolling } from "@/lib/hooks/usePolling";
import { computeJumpRun } from "@/lib/winds/jumprun";
import type { SurfaceWind, WindsData } from "@/lib/winds/types";

export default function Board() {
  const [showMap, setShowMap] = useState(false); // phones show one at a time
  const winds = usePolling<WindsData>("/api/winds", 5 * 60_000);
  const surface = usePolling<SurfaceWind>("/api/surface", 5_000);
  const planes = usePolling<AircraftData>("/api/aircraft", 3_000);

  const layers = winds.data?.layers ?? null;
  const jumpRun = useMemo(() => (layers ? computeJumpRun(layers, CONFIG) : null), [layers]);
  // Never leave planes frozen on the map when tracking drops out
  const aircraft = planes.failed ? null : (planes.data?.aircraft ?? null);

  return (
    <main className="flex h-dvh overflow-hidden">
      <div
        className={`${showMap ? "hidden" : "flex"} md:flex w-full md:w-96 2xl:w-[30rem] shrink-0 flex-col bg-[#0c1018] text-slate-200`}
      >
        <header className="px-6 pt-5 pb-4 border-b border-white/[0.06]">
          <h1 className="text-lg 2xl:text-2xl font-semibold text-white tracking-tight">{DZ.name}</h1>
          <WindsStatus fetchedAt={winds.data?.fetchedAt ?? null} failed={winds.failed} />
        </header>
        <div className="flex-1 overflow-y-auto panel-scroll px-6 py-5 2xl:py-4 pb-24 md:pb-5 space-y-6 2xl:space-y-4">
          <JumpRun jumpRun={jumpRun} failed={winds.failed} />
          <SurfaceWindCard reading={surface.data} failed={surface.failed} />
          <JumpPlanes aircraft={aircraft} failed={planes.failed} />
          <WindsAloft layers={layers} />
        </div>
      </div>

      <div className={`${showMap ? "block" : "hidden"} md:block flex-1 min-w-0`}>
        <MapView jumpRun={jumpRun} aircraft={aircraft} />
      </div>

      <button
        onClick={() => setShowMap((v) => !v)}
        className="fixed bottom-6 right-6 z-50 md:hidden rounded-full px-5 h-12 font-semibold shadow-2xl bg-[#1a2130] border border-slate-600/60 text-white"
      >
        {showMap ? "Winds" : "Map"}
      </button>
    </main>
  );
}
