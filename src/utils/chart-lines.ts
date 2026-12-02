/**
 * How the lines of the history chart are drawn. The style of a line says what kind of figure it is, the colour which one of that kind:
 * solid was measured, dashed is recommended by the fixed formula, dash-dot is what the workload was set to, dotted is a forecast.
 */
export type LineKind = 'actual' | 'replicas' | 'recommended' | 'configured' | 'forecast';

export const DASHES: Record<LineKind, { width: number; type: 'solid' | number[] }> = {
  actual: { width: 1.5, type: 'solid' },
  replicas: { width: 1, type: 'solid' },
  recommended: { width: 1.2, type: [7, 4] },
  configured: { width: 1.2, type: [9, 3, 2, 3] },
  forecast: { width: 1.4, type: [2, 3] }
};

/**
 * How a line looks. The recommended lines of the four bases often lie on one another (the same figure at P90, P95, P99 and MAX, or a floor that holds them all), and a line
 * drawn over another hides it. So each base has its own look and they are drawn as nested bands: MAX is the widest and the faintest, under everything; P99 and P95 are narrower
 * and stronger over it; P90 is the thinnest and solid, on top. Where they coincide every colour shows round the one inside it, and each base keeps its own dash.
 */
export interface LineLook {
  width: number;
  type: 'solid' | number[];
  opacity: number;
  /** the order the lines of a kind are drawn in: a larger one is in front */
  z: number;
}

const CALIBER_LOOK: Record<string, LineLook> = {
  MAX: { width: 8, type: 'solid', opacity: 0.32, z: 5 },
  P99: { width: 5.6, type: [12, 5], opacity: 0.6, z: 6 },
  P95: { width: 3.6, type: [7, 4], opacity: 0.85, z: 7 },
  P90: { width: 1.6, type: 'solid', opacity: 1, z: 8 }
};

/** the look of a line of a kind (and, for the recommended lines, of the base it is made of) */
export function lookOf(kind: LineKind, caliber?: string): LineLook {
  if (kind === 'recommended' && caliber && CALIBER_LOOK[caliber]) return CALIBER_LOOK[caliber];
  const { width, type } = DASHES[kind];
  return { width, type, opacity: kind === 'forecast' ? 0.9 : 1, z: kind === 'recommended' ? 8 : 0 };
}

/** the dash of a kind as an SVG attribute, for the legend and the tooltip */
export function dashArray(kind: LineKind, caliber?: string) {
  const { type } = lookOf(kind, caliber);
  return type === 'solid' ? 'none' : type.join(' ');
}

/** the stroke of the small sample of a line in the legend and the tooltip: the line as it is drawn, kept thin enough to read beside its name */
export function sampleOf(kind: LineKind, caliber?: string) {
  const { width, opacity } = lookOf(kind, caliber);
  return { width: Math.min(Math.max(width, 2), 4), opacity: Math.max(opacity, 0.55) };
}

/** the four bases pass the colour-vision checks pairwise, on both surfaces; the measured values are the neutral ink */
const CALIBER = { P90: '#0d9488', P95: '#2563eb', P99: '#d97706', MAX: '#be123c' };
const FORECAST = ['#7c3aed', '#65a30d', '#db2777', '#92400e', '#0891b2', '#ea580c', '#4338ca', '#a16207'];

export const LINE_COLORS = {
  light: {
    actual: '#334155',
    replicas: '#60a5fa',
    idle: '#b8c0cc',
    caliber: { ...CALIBER, running: '#64748b' },
    forecast: FORECAST
  },
  dark: {
    actual: '#e2e8f0',
    replicas: '#60a5fa',
    idle: '#64748b',
    caliber: { ...CALIBER, running: '#94a3b8' },
    forecast: FORECAST
  }
};
