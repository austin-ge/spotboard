"use client";

import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import WindArrow from "@/components/WindArrow";
import type { AircraftPosition } from "@/lib/adsb/types";
import { CONFIG, DZ, MAP_ZONES } from "@/lib/config";
import { destinationPoint } from "@/lib/geo";
import { MPH_TO_KTS } from "@/lib/surface";
import { describeOffset, windColor } from "@/lib/winds/display";
import type { JumpRunResult, SurfaceWind } from "@/lib/winds/types";

const DZ_POINT: [number, number] = [DZ.lon, DZ.lat];
const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

// Top-down plane silhouettes — nose points up (north/0°) so icon-rotate matches track heading
const JUMP_PLANE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-32 -32 64 64"><path d="M 0 -28 C -4.5 -28 -6 -23 -6 -16 L -6 -4 L -29 3 L -29 8 L -6 6 L -6 16 L -14 21 L -14 23 L 0 20 L 14 23 L 14 21 L 6 16 L 6 6 L 29 8 L 29 3 L 6 -4 L 6 -16 C 6 -23 4.5 -28 0 -28 Z" fill="white"/></svg>`;

const TRAFFIC_PLANE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-32 -32 64 64"><path d="M 0 -25 L -2.2 -22 L -2.2 -4 L -25 4 L -25 8 L -2.2 5.5 L -2.2 15 L -9 19.5 L -9 21 L 0 18.5 L 9 21 L 9 19.5 L 2.2 15 L 2.2 5.5 L 25 8 L 25 4 L 2.2 -4 L 2.2 -22 Z" fill="white"/></svg>`;

async function addPlaneImage(map: mapboxgl.Map, name: string, svg: string): Promise<void> {
  if (map.hasImage(name)) return;
  const size = 128;
  const img = new window.Image(size, size);
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(`failed to load ${name} SVG`));
  });
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(img, 0, 0, size, size);
  const imageData = ctx.getImageData(0, 0, size, size);
  if (!map.hasImage(name)) {
    map.addImage(name, imageData, { sdf: true, pixelRatio: 2 });
  }
}

function setFeatures(map: mapboxgl.Map, source: string, features: GeoJSON.Feature[]) {
  map.getSource<mapboxgl.GeoJSONSource>(source)?.setData({ type: "FeatureCollection", features });
}

function point(coordinates: [number, number], properties: GeoJSON.GeoJsonProperties): GeoJSON.Feature {
  return { type: "Feature", properties, geometry: { type: "Point", coordinates } };
}

function line(coordinates: [number, number][]): GeoJSON.Feature {
  return { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } };
}

function drawZones(map: mapboxgl.Map) {
  setFeatures(map, "map-zones", MAP_ZONES.map((z) => ({
    type: "Feature",
    properties: { color: z.color },
    geometry: { type: "Polygon", coordinates: [z.outline] },
  })));
  setFeatures(map, "map-zone-labels", MAP_ZONES.map((z) => {
    const bounds = z.outline.reduce(
      (b, p) => b.extend(p),
      new mapboxgl.LngLatBounds(z.outline[0], z.outline[0])
    );
    return point(bounds.getCenter().toArray() as [number, number], { label: z.label });
  }));
}

/** Ends of the planned jump run */
function jumpRunLine({ headingTrueDeg, offsetMiles, crossOffsetMiles }: JumpRunResult) {
  const abeam = destinationPoint(DZ_POINT, headingTrueDeg + 90, crossOffsetMiles);
  const greenLight = destinationPoint(abeam, headingTrueDeg, offsetMiles);
  const end = destinationPoint(greenLight, headingTrueDeg, CONFIG.drift.jumpRunLengthMiles);
  return { greenLight, end };
}

/** Show the DZ, landing areas and the whole jump run */
function fitView(map: mapboxgl.Map, jumpRun: JumpRunResult | null) {
  const { clientWidth, clientHeight } = map.getContainer();
  if (!clientWidth || !clientHeight) return; // hidden on phones
  const bounds = new mapboxgl.LngLatBounds(DZ_POINT, DZ_POINT);
  MAP_ZONES.forEach((z) => z.outline.forEach((p) => bounds.extend(p)));
  if (jumpRun) {
    const { greenLight, end } = jumpRunLine(jumpRun);
    bounds.extend(greenLight).extend(end);
  }
  const padding = Math.min(clientWidth, clientHeight) * 0.27;
  map.fitBounds(bounds, { padding, maxZoom: 14.5, animate: false });
}

/** Label with a dot at the green light point */
function greenLightMarker(jumpRun: JumpRunResult) {
  const { along, across } = describeOffset(jumpRun);
  const el = document.createElement("div");
  el.className = "green-light";
  const label = document.createElement("div");
  label.className = "green-light-label";
  const title = document.createElement("strong");
  title.textContent = "Green light";
  const words = (part: typeof along) =>
    (part.value === "0.0 mi" ? part.label : `${part.value} ${part.label}`).replace("light ", "");
  label.append(title, words(along), document.createElement("br"), words(across));
  el.append(label);
  const marker = new mapboxgl.Marker({ element: el }).setLngLat(jumpRunLine(jumpRun).greenLight);
  return { marker, label };
}

/** Top right corner kept clear for GroundWind, sized for the hangar screen */
const WIND_BOX = { width: 170, height: 220 };

/** Put the label on whichever side of the dot hides the least of the run, landing areas and DZ pin */
function placeLabel(map: mapboxgl.Map, jumpRun: JumpRunResult, label: HTMLElement) {
  const { clientWidth, clientHeight } = map.getContainer();
  const { greenLight, end } = jumpRunLine(jumpRun);
  const dot = map.project(greenLight);
  const pin = map.project(DZ_POINT);

  // Points along everything worth keeping visible
  const keep: { x: number; y: number }[] = [];
  const addLine = (from: mapboxgl.Point, to: mapboxgl.Point) => {
    for (let i = 0; i <= 20; i++) {
      keep.push({ x: from.x + ((to.x - from.x) * i) / 20, y: from.y + ((to.y - from.y) * i) / 20 });
    }
  };
  addLine(dot, map.project(end));
  addLine(pin, new mapboxgl.Point(pin.x, pin.y - 30));
  MAP_ZONES.forEach((z) =>
    z.outline.slice(1).forEach((p, i) => addLine(map.project(z.outline[i]), map.project(p)))
  );

  const gap = 16;
  const w = label.offsetWidth;
  const h = label.offsetHeight;
  const [left, middle, right] = [-gap - w, -w / 2, gap];
  const [above, level, below] = [-gap - h, -h / 2, gap];
  const spots = [
    [right, level], [left, level], [middle, below], [middle, above],
    [right, above], [right, below], [left, above], [left, below],
  ];
  let best = spots[0];
  let bestCost = Infinity;
  for (const spot of spots) {
    const x = dot.x + spot[0];
    const y = dot.y + spot[1];
    const offMap = x < 0 || y < 0 || x + w > clientWidth || y + h > clientHeight;
    const underWindBox = x + w > clientWidth - WIND_BOX.width && y < WIND_BOX.height;
    const hidden = keep.filter((p) => p.x > x && p.x < x + w && p.y > y && p.y < y + h).length;
    const cost = hidden + (offMap || underWindBox ? 1000 : 0);
    if (cost < bestCost) [best, bestCost] = [spot, cost];
  }
  // Measured from the middle of the dot
  label.style.left = `calc(50% + ${best[0]}px)`;
  label.style.top = `calc(50% + ${best[1]}px)`;
}

function drawJumpRun(map: mapboxgl.Map, jumpRun: JumpRunResult | null) {
  if (!jumpRun) {
    setFeatures(map, "jump-run", []);
    setFeatures(map, "jump-run-arrow", []);
    return;
  }
  const { greenLight, end } = jumpRunLine(jumpRun);
  setFeatures(map, "jump-run", [line([greenLight, end])]);
  setFeatures(map, "jump-run-arrow", [point(end, { bearing: jumpRun.headingTrueDeg })]);
}

function drawAircraft(map: mapboxgl.Map, aircraft: AircraftPosition[]) {
  setFeatures(map, "aircraft", aircraft.map((ac) =>
    point([ac.lon, ac.lat], { isJumpPlane: ac.isJumpPlane, track: ac.trackDeg ?? 0 })
  ));
  setFeatures(map, "aircraft-labels", aircraft.map((ac) => {
    const name = ac.tailNumber ?? (ac.isJumpPlane ? ac.hex.toUpperCase() : "");
    const alt = ac.altitudeFt === null ? "" : String(Math.round(ac.altitudeFt / 100));
    return point([ac.lon, ac.lat], { label: `${name} ${alt}`.trim(), isJumpPlane: ac.isJumpPlane });
  }));
  // Where each jump plane will be in one minute
  setFeatures(map, "aircraft-tracks", aircraft.flatMap((ac) => {
    if (!ac.isJumpPlane || ac.trackDeg === null || (ac.groundSpeedKts ?? 0) <= 20) return [];
    const from: [number, number] = [ac.lon, ac.lat];
    const miles = (ac.groundSpeedKts! * 1.15078) / 60;
    return [line([from, destinationPoint(from, ac.trackDeg, miles)])];
  }));
}

/** In the corner, so it never covers the DZ or the jump run */
function GroundWind({ wind }: { wind: SurfaceWind }) {
  const color = windColor(Math.max(wind.speedMph, wind.gustMph ?? 0) * MPH_TO_KTS);
  return (
    <div className="absolute top-4 right-4 flex flex-col items-center rounded-lg bg-[#0c1018]/80 px-4 py-3 text-white pointer-events-none">
      <span className="text-sm 2xl:text-lg text-slate-200">Ground wind</span>
      {wind.directionDeg !== null && (
        <WindArrow directionDeg={wind.directionDeg} color={color} className="w-14 h-14 2xl:w-24 2xl:h-24 my-1" />
      )}
      <span className="text-lg 2xl:text-3xl font-semibold tabular-nums">{Math.round(wind.speedMph)} mph</span>
    </div>
  );
}

interface MapViewProps {
  jumpRun: JumpRunResult | null;
  aircraft: AircraftPosition[] | null;
  /** Current reading only; null when the station is offline */
  groundWind: SurfaceWind | null;
}

export default function MapView({ jumpRun, aircraft, groundWind }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  /** Set once the style and our layers are in place, so nothing is drawn too early and lost */
  const [map, setMap] = useState<mapboxgl.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current || !TOKEN) return;
    let removed = false;

    const map = new mapboxgl.Map({
      accessToken: TOKEN,
      container: containerRef.current,
      style: DZ.mapStyle,
      center: DZ_POINT,
      zoom: 13,
      // North stays up so the wind arrow always points the right way
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    map.touchZoomRotate.disableRotation();
    new mapboxgl.Marker({ color: "#ef4444", scale: 0.7 }).setLngLat(DZ_POINT).addTo(map);

    map.on("load", async () => {
      await Promise.all([
        addPlaneImage(map, "plane-jump", JUMP_PLANE_SVG),
        addPlaneImage(map, "plane-traffic", TRAFFIC_PLANE_SVG),
      ]).catch((err) => console.warn("plane icon load failed", err));
      if (removed) return;

      // Map zones (landing areas, POIs) — rendered below jump run
      map.addSource("map-zones", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addSource("map-zone-labels", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "map-zones-fill",
        type: "fill",
        source: "map-zones",
        paint: {
          "fill-color": ["get", "color"],
          "fill-opacity": 0.25,
        },
      });

      map.addLayer({
        id: "map-zones-outline",
        type: "line",
        source: "map-zones",
        paint: {
          "line-color": ["get", "color"],
          "line-width": 2,
          "line-opacity": 0.8,
        },
      });

      map.addLayer({
        id: "map-zone-labels",
        type: "symbol",
        source: "map-zone-labels",
        layout: {
          "text-field": ["get", "label"],
          "text-size": 13,
          "text-font": ["DIN Pro Medium", "Arial Unicode MS Bold"],
          "text-allow-overlap": true,
        },
        paint: {
          "text-color": "#ffffff",
          "text-halo-color": "#000000",
          "text-halo-width": 1.5,
        },
      });

      // Jump run line source
      map.addSource("jump-run", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      // Glow layer
      map.addLayer({
        id: "jump-run-glow",
        type: "line",
        source: "jump-run",
        paint: {
          "line-color": "#76ff03",
          "line-width": 8,
          "line-opacity": 0.3,
          "line-blur": 4,
        },
      });

      // Main line
      map.addLayer({
        id: "jump-run-line",
        type: "line",
        source: "jump-run",
        paint: {
          "line-color": "#76ff03",
          "line-width": 3,
          "line-opacity": 0.9,
        },
      });

      // Arrow at end
      map.addSource("jump-run-arrow", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "jump-run-arrow",
        type: "symbol",
        source: "jump-run-arrow",
        layout: {
          "icon-image": "plane-jump",
          "icon-size": 0.6,
          "icon-rotate": ["get", "bearing"],
          "icon-rotation-alignment": "map",
          "icon-allow-overlap": true,
        },
        paint: {
          "icon-color": "#76ff03",
        },
      });

      // Aircraft tracking layer
      map.addSource("aircraft", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addSource("aircraft-labels", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      // Projected track vector (jump planes only) — drawn under icons
      map.addSource("aircraft-tracks", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "aircraft-tracks",
        type: "line",
        source: "aircraft-tracks",
        paint: {
          "line-color": "#00e5ff",
          "line-width": 1.5,
          "line-opacity": 0.55,
          "line-dasharray": [2, 2],
        },
      });

      // Aircraft icons — distinct silhouettes for jump planes vs traffic
      map.addLayer({
        id: "aircraft-icons",
        type: "symbol",
        source: "aircraft",
        layout: {
          "icon-image": [
            "case",
            ["get", "isJumpPlane"],
            "plane-jump",
            "plane-traffic",
          ],
          "icon-size": ["case", ["get", "isJumpPlane"], 0.7, 0.4],
          "icon-rotate": ["get", "track"],
          "icon-rotation-alignment": "map",
          "icon-allow-overlap": true,
        },
        paint: {
          // Jump planes = bright cyan with glow, other traffic = dim gray
          "icon-color": [
            "case",
            ["get", "isJumpPlane"],
            "#00e5ff",
            "#9e9e9e",
          ],
          "icon-halo-color": [
            "case",
            ["get", "isJumpPlane"],
            "rgba(0, 229, 255, 0.65)",
            "rgba(0, 0, 0, 0)",
          ],
          "icon-halo-width": ["case", ["get", "isJumpPlane"], 1.5, 0],
          "icon-halo-blur": ["case", ["get", "isJumpPlane"], 2, 0],
          "icon-opacity": [
            "case",
            ["get", "isJumpPlane"],
            1.0,
            0.55,
          ],
        },
      });

      // Aircraft altitude/tail labels
      map.addLayer({
        id: "aircraft-labels",
        type: "symbol",
        source: "aircraft-labels",
        layout: {
          "text-field": ["get", "label"],
          "text-size": 11,
          "text-font": ["DIN Pro Medium", "Arial Unicode MS Bold"],
          "text-offset": [0, 1.8],
          "text-allow-overlap": false,
        },
        paint: {
          "text-color": [
            "case",
            ["get", "isJumpPlane"],
            "#00e5ff",
            "#bdbdbd",
          ],
          "text-halo-color": "#000000",
          "text-halo-width": 1.2,
        },
      });

      drawZones(map);
      setMap(map);
    });

    return () => {
      removed = true;
      setMap(null);
      map.remove();
    };
  }, []);

  useEffect(() => {
    if (!map) return;
    drawJumpRun(map, jumpRun);
    fitView(map, jumpRun);
    const light = jumpRun && greenLightMarker(jumpRun);
    light?.marker.addTo(map);
    const place = () => light && placeLabel(map, jumpRun, light.label);
    place();
    map.on("moveend", place);

    // On phones the map starts hidden, so measure and fit it again once shown
    const resizer = new ResizeObserver(() => {
      map.resize();
      fitView(map, jumpRun);
      place();
    });
    resizer.observe(map.getContainer());
    return () => {
      resizer.disconnect();
      map.off("moveend", place);
      light?.marker.remove();
    };
  }, [map, jumpRun]);

  useEffect(() => {
    if (map) drawAircraft(map, aircraft ?? []);
  }, [map, aircraft]);

  if (!TOKEN) {
    return (
      <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
        Set NEXT_PUBLIC_MAPBOX_TOKEN to show the map
      </div>
    );
  }
  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />
      {groundWind && <GroundWind wind={groundWind} />}
    </div>
  );
}
