import { formatBytes, formatCores, formatDecimal } from './format.ts';

type Say = (key: string, named?: Record<string, unknown>) => string;

/** the tag colour of each class */
export const CLASS_TAG_TYPE = { cpu: 'info', memory: 'warning', gpu: 'error', balanced: 'success' } as const;

/** the classes in the order they are offered */
export const RESOURCE_CLASSES: Api.Forecast.ResourceClassName[] = ['cpu', 'memory', 'gpu', 'balanced'];

/** The use (or, for MAX, the need) of one Pod the class compares, with the thresholds it is held against; "" without figures. */
function measuredText(value: Api.Forecast.ModuleClass, say: Say) {
  if (!value.gib_per_core) return '';
  const named = {
    caliber: value.caliber,
    period: value.period || '-',
    cpu: formatCores(value.cpu_cores ?? 0, 3),
    memory: formatBytes(value.memory_bytes ?? 0, 2),
    cpuAt: value.cpu_at || '',
    memoryAt: value.memory_at || '',
    ratio: formatDecimal(value.gib_per_core, 2),
    low: formatDecimal(value.cpu_below, 1),
    high: formatDecimal(value.memory_from, 1)
  };
  return say(value.caliber === 'MAX' ? 'measuredNeed' : 'measuredUse', named);
}

/**
 * What the resource class of a module comes from, in one sentence: the setting of the module, a Pod that asks for GPUs, the GPUs a Pod uses, or the memory of a Pod held against
 * its CPU; why there is none otherwise.
 */
export function classBasis(value: Api.Forecast.ModuleClass | null | undefined, say: Say) {
  if (!value) return say('none');
  const parts: string[] = [];
  if (value.gpu_cards) {
    parts.push(say('gpuUse', { cards: formatDecimal(value.gpu_cards, 2), from: formatDecimal(value.gpu_from, 2) }));
  }
  const measured = measuredText(value, say);
  if (measured) parts.push(measured);
  const detail = parts.join(say('join'));
  if (value.from === 'module') return detail ? say('setAndMeasured', { measured: detail }) : say('set');
  if (value.from === 'gpu_request') return detail ? say('asksAndMeasured', { measured: detail }) : say('asks');
  return detail || say('none');
}
