import { formatBytes, formatCores, formatDecimal } from './format.ts';

type Say = (key: string, named?: Record<string, unknown>) => string;

/** What the resource class of a module comes from, in one sentence: the setting of the module, or the use of one Pod it was worked out of; why there is none otherwise. */
export function classBasis(value: Api.Forecast.ModuleClass | null | undefined, say: Say) {
  const measured =
    value && value.gib_per_core
      ? say('measured', {
          period: value.period || '-',
          cpu: formatCores(value.cpu_cores ?? 0, 3),
          memory: formatBytes(value.memory_bytes ?? 0, 2),
          ratio: formatDecimal(value.gib_per_core, 1),
          threshold: formatDecimal(value.threshold, 1)
        })
      : '';
  if (value?.from === 'module') return measured ? say('setAndMeasured', { measured }) : say('set');
  return measured || say('none');
}
