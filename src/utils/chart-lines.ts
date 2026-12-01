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

/** the dash of a kind as an SVG attribute, for the legend and the tooltip */
export function dashArray(kind: LineKind) {
  const { type } = DASHES[kind];
  return type === 'solid' ? 'none' : type.join(' ');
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
