/** The colour of each running state of a module, one meaning one colour: the list and the report use the same. */
export const MODULE_STATE_TYPE: Record<Api.Forecast.ModuleState, 'default' | 'info' | 'success' | 'warning' | 'error'> =
  {
    disabled: 'default',
    observe: 'default',
    failing: 'error',
    waiting: 'info',
    expired: 'warning',
    degraded: 'error',
    uncertain: 'info',
    operator_offline: 'warning',
    idle: 'default',
    normal: 'success'
  };

export const MODULE_STATE_ICON: Record<Api.Forecast.ModuleState, string> = {
  disabled: 'carbon:subtract-alt',
  observe: 'carbon:view',
  failing: 'carbon:warning-filled',
  waiting: 'carbon:time',
  expired: 'carbon:warning-alt',
  degraded: 'carbon:warning-filled',
  uncertain: 'carbon:help',
  operator_offline: 'carbon:cloud-offline',
  idle: 'carbon:pause',
  normal: 'carbon:checkmark-filled'
};

/** the states in the order they are judged: the first that holds is shown */
export const MODULE_STATES: Api.Forecast.ModuleState[] = [
  'disabled',
  'observe',
  'failing',
  'waiting',
  'expired',
  'degraded',
  'uncertain',
  'operator_offline',
  'idle',
  'normal'
];
