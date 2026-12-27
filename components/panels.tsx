"use client";

import WindArrow from "@/components/WindArrow";
import { describeFlight } from "@/lib/adsb/flight";
import type { AircraftData } from "@/lib/adsb/types";
import { CONFIG, METAR_STATIONS } from "@/lib/config";
import { timeAgo, useNow } from "@/lib/hooks/useNow";
import { METAR_OLD_MS, type Metar } from "@/lib/metar";
import { MPH_TO_KTS, SURFACE_STALE_MS } from "@/lib/surface";
import { cardinal, describeOffset, windColor } from "@/lib/winds/display";
import type { JumpRunResult, StrongWinds, SurfaceWind, WindLayer } from "@/lib/winds/types";

function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 2xl:space-y-2">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm 2xl:text-lg font-semibold text-slate-400">{title}</h2>
        {aside && <span className="text-xs 2xl:text-base text-slate-400">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="text-center rounded-lg bg-white/[0.04] px-1 py-3 2xl:py-2">
      <div className="text-xl 2xl:text-3xl font-mono font-semibold text-white tabular-nums">{value}</div>
      <div className="text-xs 2xl:text-base text-slate-400 mt-0.5">{label}</div>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg bg-white/[0.03] py-4 2xl:py-3 text-center text-sm 2xl:text-lg text-slate-400">{children}</p>;
}

export function WindsStatus({ fetchedAt, failed }: { fetchedAt: number | null; failed: boolean }) {
  const now = useNow();
  // The server refreshes every 15 minutes and the page asks every 5
  const old = fetchedAt !== null && now - fetchedAt > 30 * 60_000;
  const [dot, text] =
    fetchedAt === null
      ? failed
        ? ["bg-red-400", "Forecast unavailable, retrying"]
        : ["bg-amber-400", "Loading forecast"]
      : [old ? "bg-red-400" : "bg-emerald-400", `Forecast updated ${timeAgo(fetchedAt, now)}`];
  return (
    <p className={`mt-1.5 flex items-center gap-2 text-sm ${old ? "text-red-400 font-semibold" : "text-slate-400"}`}>
      <span className={`w-2 h-2 rounded-full ${dot}`} />
      {text}
    </p>
  );
}

const threeDigits = (deg: number) => String(deg).padStart(3, "0");

const HERO = "leading-none font-mono font-bold tabular-nums tracking-tight";

/** A notice, not a decision: the board keeps its run and shows the other option */
export function StrongWindNotice({ winds, jumpRun }: { winds: StrongWinds; jumpRun: JumpRunResult }) {
  const { layer, crosswindKts, intoWind } = winds;
  const describe = (run: JumpRunResult) => {
    const { along, across } = describeOffset(run);
    const side = across.label === "over the DZ" ? across.label : `${across.value} ${across.label}`;
    const light = along.value === "0.0 mi" ? "even with DZ" : `${along.value} ${along.label.replace("light ", "")}`;
    return `${side}, green light ${light}, ${run.groundSpeedKts} kt ground speed, ${run.separationSeconds} s between groups`;
  };
  return (
    <div role="status" className="rounded-lg border-2 border-amber-400 bg-[#1f1a0c]/95 px-4 py-3 text-amber-50 tabular-nums">
      <p className="text-base 2xl:text-3xl font-bold text-amber-300">
        Strong upper winds: {layer.speedKts} kt at {layer.altitudeFt.toLocaleString("en-US")} ft
      </p>
      <p className="text-sm 2xl:text-xl">
        From {threeDigits(layer.directionDeg || 360)}&deg; true
        {Math.abs(crosswindKts) >= 5 &&
          `, ${Math.abs(crosswindKts)} kt across the run from the ${crosswindKts > 0 ? "right" : "left"}`}
      </p>
      {intoWind && intoWind.headingDeg !== jumpRun.headingDeg && (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm 2xl:text-xl">
          <dt className="font-bold">{threeDigits(jumpRun.headingDeg)}&deg; planned</dt>
          <dd>{describe(jumpRun)}</dd>
          <dt className="font-bold">{threeDigits(intoWind.headingDeg)}&deg; into wind</dt>
          <dd>{describe(intoWind)}</dd>
        </dl>
      )}
    </div>
  );
}

export function JumpRun({ jumpRun, failed }: { jumpRun: JumpRunResult | null; failed: boolean }) {
  if (!jumpRun) {
    return (
      <Section title="Jump run">
        <Note>{failed ? "No forecast, so no jump run" : "Waiting for winds"}</Note>
      </Section>
    );
  }
  const { headingDeg, headingMode, separationSeconds, groundSpeedKts } = jumpRun;
  const { along, across } = describeOffset(jumpRun);
  // With a set track, the side offset is what changes from load to load
  const fixed = headingMode !== "AUTO";
  return (
    <Section
      title="Jump run"
      aside={fixed ? `Always ${CONFIG.heading.mode === "RUNWAY" ? CONFIG.heading.headingsDeg.map(threeDigits).join(" or ") : threeDigits(headingDeg)}` : undefined}
    >
      <div className="flex items-end justify-between">
        <div>
          <div className={`${HERO} text-7xl 2xl:text-9xl text-[#76ff03] glow-accent`}>
            {threeDigits(headingDeg)}&deg;
          </div>
          <div className="text-sm 2xl:text-xl text-slate-300 mt-2 2xl:mt-0">Magnetic track, {cardinal(headingDeg)}</div>
        </div>
        <div className="text-right">
          <div className={`${HERO} text-5xl 2xl:text-8xl text-white`}>
            {separationSeconds}
            <span className="text-2xl 2xl:text-5xl text-slate-400">s</span>
          </div>
          <div className="text-sm 2xl:text-xl text-slate-300 mt-2 2xl:mt-0">between groups</div>
        </div>
      </div>
      {fixed && (
        <div className="rounded-lg bg-white/[0.04] px-4 py-2 2xl:py-1 flex items-baseline justify-between">
          <span className="text-3xl 2xl:text-[2.75rem] 2xl:leading-tight font-bold text-[#76ff03] tabular-nums">
            {across.label === "over the DZ" ? "Over the DZ" : `${across.value} ${across.label.replace(" of DZ", "")}`}
          </span>
          <span className="text-sm 2xl:text-xl text-slate-300">{across.label === "over the DZ" ? "no offset" : "of the DZ"}</span>
        </div>
      )}
      <div className={`grid ${fixed ? "grid-cols-2" : "grid-cols-3"} gap-2 pt-1 2xl:pt-0`}>
        <Stat {...along} />
        {!fixed && <Stat {...across} />}
        <Stat value={`${groundSpeedKts} kt`} label="ground speed" />
      </div>
    </Section>
  );
}

export function SurfaceWindCard({ reading, failed }: { reading: SurfaceWind | null; failed: boolean }) {
  const now = useNow();
  if (!reading) {
    return (
      <Section title="Ground wind">
        <Note>{failed ? "Weather station offline" : "Waiting for the weather station"}</Note>
      </Section>
    );
  }
  const stale = now - reading.observedAt > SURFACE_STALE_MS;
  if (stale) {
    return (
      <Section title="Ground wind">
        <Note>Weather station offline, last reading {timeAgo(reading.observedAt, now)}</Note>
      </Section>
    );
  }
  const { speedMph, gustMph, directionDeg } = reading;
  const color = windColor(Math.max(speedMph, gustMph ?? 0) * MPH_TO_KTS);
  return (
    <Section title="Ground wind" aside="Live from the DZ station">
      <div className="flex items-center gap-4 rounded-lg bg-white/[0.04] px-4 py-3 2xl:py-2">
        {directionDeg !== null && <WindArrow directionDeg={directionDeg} color={color} className="w-10 h-10 2xl:w-16 2xl:h-16" />}
        <div className="font-mono tabular-nums">
          <span className="text-5xl 2xl:text-7xl leading-none font-bold" style={{ color }}>
            {Math.round(speedMph)}
          </span>
          <span className="ml-1.5 text-sm 2xl:text-2xl text-slate-400">mph</span>
        </div>
        <div className="ml-auto text-right text-sm 2xl:text-2xl text-slate-200 tabular-nums">
          {gustMph !== null && <div>gust {Math.round(gustMph)} mph</div>}
          {directionDeg !== null && (
            <div>
              from {Math.round(directionDeg)}&deg; {cardinal(directionDeg)}
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}

export function JumpPlanes({ data, failed }: { data: AircraftData | null; failed: boolean }) {
  const now = useNow();
  const planes = data?.aircraft.filter((ac) => ac.isJumpPlane) ?? [];
  const last = data?.lastJumpRun;
  const lastRun =
    last && `${last.actualKts} kt actual, ${last.predictedKts} predicted, ${last.tailNumber} ${timeAgo(last.at, now)}`;
  return (
    <Section title="Jump planes" aside={lastRun && <span className="hidden 2xl:inline">Last run: {lastRun}</span>}>
      {lastRun && <p className="2xl:hidden text-sm text-slate-300 tabular-nums">Last jump run: {lastRun}</p>}
      {planes.length === 0 && (
        <Note>{failed ? "Plane tracking offline" : data ? "None in the air" : "Looking for planes"}</Note>
      )}
      <div className="grid 2xl:grid-cols-2 gap-2 empty:hidden">
        {planes.map((ac) => (
          <div key={ac.hex} className="rounded-lg bg-white/[0.04] px-4 2xl:px-3 py-3 2xl:py-1.5 tabular-nums">
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-base 2xl:text-xl font-semibold text-[#00e5ff]">
                {ac.tailNumber ?? ac.hex.toUpperCase()}
              </span>
              <span className={`text-sm 2xl:text-lg ${ac.onJumpRun ? "font-semibold text-[#76ff03]" : "text-slate-200"}`}>
                {ac.onJumpRun ? "On jump run" : describeFlight(ac, CONFIG)}
              </span>
            </div>
            <div className="font-mono text-lg 2xl:text-2xl font-semibold text-white">
              {ac.altitudeFt === null ? "On the ground" : ac.altitudeFt.toLocaleString()}
              {ac.altitudeFt !== null && <span className="text-xs 2xl:text-base font-normal text-slate-400"> ft MSL</span>}
              <span className="ml-4">{ac.groundSpeedKts === null ? "—" : Math.round(ac.groundSpeedKts)}</span>
              <span className="text-xs 2xl:text-base font-normal text-slate-400"> kt</span>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

const CATEGORY_COLORS: Record<string, string> = {
  VFR: "text-emerald-400",
  MVFR: "text-sky-400",
  IFR: "text-red-400",
  LIFR: "text-fuchsia-400",
};

function metarWind({ windKts, gustKts, windDirectionDeg, windVariable }: Metar): string {
  if (windKts === null) return "Wind not reported";
  if (windKts === 0) return "Calm";
  const from = windVariable
    ? "Variable"
    : windDirectionDeg === null
      ? "Direction unknown"
      : `${String(windDirectionDeg).padStart(3, "0")}°`;
  return `${from} ${windKts}${gustKts === null ? "" : `, gust ${gustKts}`} kt`;
}

export function Metars({ metars, failed }: { metars: Metar[] | null; failed: boolean }) {
  const now = useNow();
  return (
    <Section title="Airport reports">
      {metars === null ? (
        <Note>{failed ? "METARs unavailable" : "Loading METARs"}</Note>
      ) : (
        <div className="grid 2xl:grid-cols-2 gap-2">
          {METAR_STATIONS.map(({ id, name }) => {
            const metar = metars.find((m) => m.station === id);
            const old = !metar || now - metar.observedAt > METAR_OLD_MS;
            return (
              <div key={id} className="rounded-lg bg-white/[0.04] px-4 py-3 2xl:py-2 text-sm 2xl:text-lg tabular-nums">
                <div className="flex items-baseline justify-between">
                  <span className="font-semibold text-white">
                    {name} <span className="font-normal text-slate-400">{id}</span>
                    {metar && !old && (
                      <span className="ml-2 text-xs 2xl:text-sm font-normal text-slate-400">
                        {timeAgo(metar.observedAt, now)}
                      </span>
                    )}
                  </span>
                  {metar && !old && metar.flightCategory && (
                    <span className={`font-semibold ${CATEGORY_COLORS[metar.flightCategory] ?? "text-slate-300"}`}>
                      {metar.flightCategory}
                    </span>
                  )}
                </div>
                {!metar || old ? (
                  <p className="text-slate-400">
                    {metar ? `No recent report, last ${timeAgo(metar.observedAt, now)}` : "No report"}
                  </p>
                ) : (
                  <>
                    <p className="font-semibold text-slate-100">{metarWind(metar)}</p>
                    <p className="text-slate-300">
                      {[metar.sky, metar.visibility && `${metar.visibility} mi`].filter(Boolean).join(", ")}
                    </p>
                    <p className="2xl:hidden mt-1 font-mono text-[11px] leading-snug text-slate-400">{metar.raw}</p>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}

export function WindsAloft({ layers }: { layers: WindLayer[] | null }) {
  if (!layers) return null;
  return (
    <Section title="Winds aloft" aside="GFS forecast, ft above ground, ° true">
      {/* Hangar screen: every 2,000 ft in one strip */}
      <div className="hidden 2xl:grid grid-cols-8 text-center font-mono tabular-nums rounded-lg bg-white/[0.04] py-2">
        {layers.filter((l) => l.altitudeFt % 2000 === 0).map((l) => {
          const color = windColor(l.speedKts);
          return (
            <div key={l.altitudeFt} className="flex flex-col items-center">
              <span className="text-base text-slate-400">{l.altitudeFt === 0 ? "Gnd" : `${l.altitudeFt / 1000}k`}</span>
              <WindArrow directionDeg={l.directionDeg} color={color} className="w-8 h-8 my-0.5" />
              <span className="text-2xl leading-tight font-semibold" style={{ color }}>
                {l.speedKts}
              </span>
              <span className="text-sm text-slate-400">{String(l.directionDeg).padStart(3, "0")}&deg;</span>
            </div>
          );
        })}
      </div>
      <div className="2xl:hidden">
        {[...layers].reverse().map((l) => {
          const color = windColor(l.speedKts);
          return (
            <div key={l.altitudeFt} className="flex items-center gap-3 py-1.5 font-mono text-sm tabular-nums">
              <span className="w-14 text-right text-slate-400">
                {l.altitudeFt === 0 ? "Ground" : l.altitudeFt.toLocaleString()}
              </span>
              <WindArrow directionDeg={l.directionDeg} color={color} />
              <span className="w-10 text-slate-400">{String(l.directionDeg).padStart(3, "0")}&deg;</span>
              <div className="flex-1 h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.min(100, (l.speedKts / 50) * 100)}%`, backgroundColor: color }}
                />
              </div>
              <span className="w-12 text-right font-semibold" style={{ color }}>
                {l.speedKts} kt
              </span>
            </div>
          );
        })}
      </div>
    </Section>
  );
}
