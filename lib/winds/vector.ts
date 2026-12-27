/** Wind as components of where it comes FROM: u = east, v = north. */
export interface WindVector {
  u: number;
  v: number;
}

export interface WindSample extends WindVector {
  altitudeFt: number;
}

export function toVector(speed: number, directionDeg: number): WindVector {
  const rad = (directionDeg * Math.PI) / 180;
  return { u: speed * Math.sin(rad), v: speed * Math.cos(rad) };
}

export function fromVector({ u, v }: WindVector): { speed: number; directionDeg: number } {
  return {
    speed: Math.hypot(u, v),
    directionDeg: ((Math.atan2(u, v) * 180) / Math.PI + 360) % 360,
  };
}

/** Blend between the samples either side of an altitude. Samples must be sorted by altitude. */
export function interpolate(samples: WindSample[], altitudeFt: number): WindVector {
  const above = samples.findIndex((s) => s.altitudeFt >= altitudeFt);
  if (above === 0) return samples[0];
  if (above === -1) return samples[samples.length - 1];
  const lo = samples[above - 1];
  const hi = samples[above];
  const t = (altitudeFt - lo.altitudeFt) / (hi.altitudeFt - lo.altitudeFt);
  return { u: lo.u + (hi.u - lo.u) * t, v: lo.v + (hi.v - lo.v) * t };
}
