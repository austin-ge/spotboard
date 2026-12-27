"use client";

import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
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
const labelAbove = ({ headingTrueDeg }: JumpRunResult) => headingTrueDeg > 90 && headingTrueDeg < 270;

function greenLightMarker(jumpRun: JumpRunResult): mapboxgl.Marker {
  const { along, across } = describeOffset(jumpRun);
  const el = document.createElement("div");
  el.className = "green-light";
  const label = document.createElement("div");
  // Keep the label off the line: the run leaves the dot along its track
  label.className = `green-light-label ${labelAbove(jumpRun) ? "above" : "below"}`;
  const title = document.createElement("strong");
  title.textContent = "Green light";
  const words = (part: typeof along) =>
    (part.value === "0.0 mi" ? part.label : `${part.value} ${part.label}`).replace("light ", "");
  label.append(title, words(along), document.createElement("br"), words(across));
  el.append(label);
  return new mapboxgl.Marker({ element: el }).setLngLat(jumpRunLine(jumpRun).greenLight);
}

/** Arrow beside the DZ pointing the way the wind blows, clear of the jump run and its label */
function groundWindMarker(
  { speedMph, gustMph, directionDeg }: SurfaceWind,
  jumpRun: JumpRunResult | null
): mapboxgl.Marker {
  const color = windColor(Math.max(speedMph, gustMph ?? 0) * MPH_TO_KTS);
  const el = document.createElement("div");
  el.className = "ground-wind";
  if (directionDeg !== null) {
    el.innerHTML =
      `<svg viewBox="0 0 24 24" width="44" height="44" style="transform:rotate(${Number(directionDeg)}deg)">` +
      `<path d="M12 2V22M12 22L6 16M12 22L18 16" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  const text = document.createElement("div");
  text.textContent = `${Math.round(speedMph)} mph`;
  el.append(text);
  // Off to the side of the run, on the opposite side from the green light label
  const track = ((jumpRun?.headingTrueDeg ?? 0) * Math.PI) / 180;
  const side: [number, number] = [Math.cos(track), Math.sin(track)];
  const wantUp = !jumpRun || !labelAbove(jumpRun);
  const flip = side[1] < 0 === wantUp ? 1 : -1;
  const distance = window.innerWidth < 768 ? 75 : 120;
  const offset: [number, number] = [side[0] * flip * distance, side[1] * flip * distance];
  return new mapboxgl.Marker({ element: el, offset }).setLngLat(DZ_POINT);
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
    const marker = jumpRun && greenLightMarker(jumpRun).addTo(map);

    // On phones the map starts hidden, so measure and fit it again once shown
    const resizer = new ResizeObserver(() => {
      map.resize();
      fitView(map, jumpRun);
    });
    resizer.observe(map.getContainer());
    return () => {
      resizer.disconnect();
      marker?.remove();
    };
  }, [map, jumpRun]);

  useEffect(() => {
    if (!map || !groundWind) return;
    const marker = groundWindMarker(groundWind, jumpRun).addTo(map);
    return () => void marker.remove();
  }, [map, groundWind, jumpRun]);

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
  return <div ref={containerRef} className="w-full h-full" />;
}
