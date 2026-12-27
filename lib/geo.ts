const EARTH_RADIUS_MILES = 3958.8;

/** Point at a bearing and distance from a start point, as [longitude, latitude]. */
export function destinationPoint(
  [lon, lat]: [number, number],
  bearingDeg: number,
  distanceMiles: number
): [number, number] {
  const d = distanceMiles / EARTH_RADIUS_MILES;
  const brng = (bearingDeg * Math.PI) / 180;
  const lat1 = (lat * Math.PI) / 180;
  const lon1 = (lon * Math.PI) / 180;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brng)
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)
    );
  return [(lon2 * 180) / Math.PI, (lat2 * 180) / Math.PI];
}
