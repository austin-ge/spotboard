"use client";

import type { AircraftPosition } from "@/lib/adsb/types";
import { JUMP_PLANES } from "@/lib/config";
import { timeAgo, useNow } from "@/lib/hooks/useNow";
import { SURFACE_STALE_MS } from "@/lib/surface";
import { cardinal, windColor } from "@/lib/winds/display";
import type { JumpRunResult, SurfaceWind, WindLayer } from "@/lib/winds/types";

const MPH_TO_KTS = 0.868976;

function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 2xl:space-y-2">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm 2xl:text-base font-semibold text-slate-400">{title}</h2>
        {aside && <span className="text-xs 2xl:text-sm text-slate-400">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="text-center rounded-lg bg-white/[0.04] px-1 py-3 2xl:py-2">
      <div className="text-xl font-mono font-semibold text-white tabular-nums">{value}</div>
      <div className="text-xs text-slate-400 mt-0.5">{label}</div>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg bg-white/[0.03] py-4 text-center text-sm text-slate-400">{children}</p>;
}

/** Arrow pointing the way the wind is blowing */
function WindArrow({ directionDeg, color, size = 20 }: { directionDeg: number; color: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="shrink-0"
      style={{ transform: `rotate(${directionDeg}deg)` }}
      aria-hidden
    >
      <path
        d="M12 2 L12 22 M12 22 L7 17 M12 22 L17 17"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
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

export function JumpRun({ jumpRun, failed }: { jumpRun: JumpRunResult | null; failed: boolean }) {
  if (!jumpRun) {
    return (
      <Section title="Jump run">
        <Note>{failed ? "No forecast, so no jump run" : "Waiting for winds"}</Note>
      </Section>
    );
  }
  const { headingDeg, headingMode, offsetMiles, crossOffsetMiles } = jumpRun;
  const side = Math.abs(crossOffsetMiles).toFixed(1);
  return (
    <Section
      title="Jump run"
      aside={headingMode === "FIXED" ? "Fixed track" : headingMode === "RUNWAY" ? "Runway track" : undefined}
    >
      <div className="text-center py-1">
        <div className="text-6xl 2xl:text-7xl leading-none font-mono font-bold text-[#76ff03] tabular-nums tracking-tight glow-accent">
          {String(headingDeg).padStart(3, "0")}&deg;
        </div>
        <div className="text-sm 2xl:text-lg text-slate-400 mt-2">GPS track {cardinal(headingDeg)}, magnetic</div>
      </div>
      <div className="grid grid-cols-2 2xl:grid-cols-4 gap-2">
        <Stat
          value={`${offsetMiles > 0 ? "+" : ""}${offsetMiles.toFixed(1)} mi`}
          label={offsetMiles < 0 ? "light before DZ" : "light past DZ"}
        />
        <Stat
          value={`${side} mi`}
          label={side === "0.0" ? "over the DZ" : crossOffsetMiles > 0 ? "right of DZ" : "left of DZ"}
        />
        <Stat value={`${jumpRun.groundSpeedKts} kt`} label="ground speed" />
        <Stat value={`${jumpRun.separationSeconds} s`} label="between groups" />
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
      <div className="flex items-center gap-4 rounded-lg bg-white/[0.04] px-4 py-3">
        {directionDeg !== null && <WindArrow directionDeg={directionDeg} color={color} size={40} />}
        <div className="font-mono tabular-nums">
          <span className="text-4xl 2xl:text-5xl font-bold" style={{ color }}>
            {Math.round(speedMph)}
          </span>
          <span className="ml-1.5 text-sm text-slate-400">mph</span>
        </div>
        <div className="ml-auto text-right text-sm 2xl:text-lg text-slate-300 tabular-nums">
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

export function JumpPlanes({ aircraft, failed }: { aircraft: AircraftPosition[] | null; failed: boolean }) {
  if (JUMP_PLANES.length === 0) {
    return (
      <Section title="Jump planes">
        <Note>No tail numbers set up yet</Note>
      </Section>
    );
  }
  const planes = (aircraft ?? []).filter((ac) => ac.isJumpPlane);
  if (planes.length === 0) {
    return (
      <Section title="Jump planes">
        <Note>{failed ? "Plane tracking offline" : aircraft ? "None in the air" : "Looking for planes"}</Note>
      </Section>
    );
  }
  return (
    <Section title="Jump planes">
      {planes.map((ac) => (
        <div key={ac.hex} className="rounded-lg bg-white/[0.04] px-4 py-3 font-mono tabular-nums">
          <div className="flex items-baseline justify-between">
            <span className="font-semibold text-[#00e5ff]">{ac.tailNumber ?? ac.hex.toUpperCase()}</span>
            {ac.verticalRateFpm !== null && Math.abs(ac.verticalRateFpm) >= 50 && (
              <span className="text-xs text-slate-400">
                {ac.verticalRateFpm > 0 ? "↑" : "↓"} {Math.abs(Math.round(ac.verticalRateFpm)).toLocaleString()} fpm
              </span>
            )}
          </div>
          <div className="mt-1 text-lg 2xl:text-2xl font-semibold text-white">
            {ac.altitudeFt === null ? "—" : ac.altitudeFt.toLocaleString()}
            <span className="text-xs font-normal text-slate-400"> ft MSL</span>
            <span className="ml-4">{ac.groundSpeedKts === null ? "—" : Math.round(ac.groundSpeedKts)}</span>
            <span className="text-xs font-normal text-slate-400"> kt</span>
          </div>
        </div>
      ))}
    </Section>
  );
}

export function WindsAloft({ layers }: { layers: WindLayer[] | null }) {
  if (!layers) return null;
  return (
    <Section title="Winds aloft" aside="GFS forecast, ft above ground, ° true">
      <div>
        {[...layers].reverse().map((l) => {
          const color = windColor(l.speedKts);
          return (
            <div key={l.altitudeFt} className="flex items-center gap-3 py-1.5 2xl:py-0.5 font-mono text-sm 2xl:text-base tabular-nums">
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
