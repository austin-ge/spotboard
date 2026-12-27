"use client";

import { useMemo, useState } from "react";
import MapView from "@/components/MapView";
import { JumpPlanes, JumpRun, Metars, StrongWindNotice, SurfaceWindCard, WindsAloft, WindsStatus } from "@/components/panels";
import type { AircraftData } from "@/lib/adsb/types";
import { DZ } from "@/lib/config";
import { useNow } from "@/lib/hooks/useNow";
import { usePolling } from "@/lib/hooks/usePolling";
import type { Metar } from "@/lib/metar";
import { SURFACE_STALE_MS } from "@/lib/surface";
import type { SurfaceWind, WindsData } from "@/lib/winds/types";

export default function Board() {
  const [showMap, setShowMap] = useState(false); // phones show one at a time
  const winds = usePolling<WindsData>("/api/winds", 5 * 60_000);
  const surface = usePolling<SurfaceWind>("/api/surface", 5_000);
  const planes = usePolling<AircraftData>("/api/aircraft", 3_000);

  const metar = usePolling<{ metars: Metar[] }>("/api/metar", 2 * 60_000);
  const now = useNow();

  const layers = winds.data?.layers ?? null;
  // Keep the same object until there is a new forecast, so the map isn't re-centered on every poll
  const fetchedAt = winds.data?.fetchedAt;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const jumpRun = useMemo(() => winds.data?.jumpRun ?? null, [fetchedAt]);
  // Never leave planes frozen on the map when tracking drops out
  const planeData = planes.failed ? null : planes.data;
  const groundWind =
    surface.data && now - surface.data.observedAt <= SURFACE_STALE_MS ? surface.data : null;

  const strongWinds = winds.data?.strongWinds;
  const notice = strongWinds && jumpRun && <StrongWindNotice winds={strongWinds} jumpRun={jumpRun} />;

  return (
    <main className="flex h-dvh overflow-hidden">
      <div
        className={`${showMap ? "hidden" : "flex"} md:flex w-full md:w-96 2xl:w-[40rem] shrink-0 flex-col bg-[#0c1018] text-slate-200`}
      >
        <header className="px-6 pt-5 pb-4 2xl:py-3 border-b border-white/[0.06] 2xl:flex items-baseline justify-between">
          <h1 className="text-lg 2xl:text-2xl font-semibold text-white tracking-tight">{DZ.name}</h1>
          <WindsStatus fetchedAt={winds.data?.fetchedAt ?? null} failed={winds.failed} />
        </header>
        <div className="flex-1 overflow-y-auto panel-scroll px-6 py-5 2xl:py-3 pb-24 md:pb-5 2xl:pb-1 space-y-6 2xl:space-y-2">
          {notice && <div className="2xl:hidden">{notice}</div>}
          <JumpRun jumpRun={jumpRun} failed={winds.failed} />
          <SurfaceWindCard reading={surface.data} failed={surface.failed} />
          <JumpPlanes data={planeData} failed={planes.failed} />
          <Metars metars={metar.data?.metars ?? null} failed={metar.failed} />
          <WindsAloft layers={layers} />
        </div>
      </div>

      <div className={`${showMap ? "block" : "hidden"} md:block relative flex-1 min-w-0`}>
        <MapView jumpRun={jumpRun} aircraft={planeData?.aircraft ?? null} groundWind={groundWind} />
        {/* The hangar panel is full, so the notice goes over the top of the map, beside the wind arrow */}
        {notice && <div className="hidden 2xl:block absolute top-4 left-4 right-44 pointer-events-none">{notice}</div>}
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
