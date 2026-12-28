import { reactive, watch } from 'vue';

const COST_KEY = 'krf_overprovision_node_monthly_cost';
function readSavedCost(): number | null {
  try {
    const raw = localStorage.getItem(COST_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : null;
  } catch {
    return null;
  }
}

/**
 * What the module list of the resource dashboard (the first level) keeps while a module page (the second level) is open: the namespace and the keyword that were
 * chosen. The list is a page of its own that is built again when the user comes back from a module, so the choices live here, outside the page, and the list
 * reads them when it is built. The window and the basis of a module page are not kept here: they are in the address of that page.
 */
const state = reactive({
  namespace: null as string | null,
  /** the cluster the list is narrowed to (a module of the same name may be in another cluster) */
  cluster: null as string | null,
  workload: null as string | null,
  keyword: '',
  /** the basis the resource classes of the list are shown at ('' = the basis of each module) */
  classCaliber: '' as '' | Api.Forecast.ClassCaliber,
  /** the window (in days) of the scaling impact summary and per-module pod/host reduction */
  days: 7 as 1 | 7 | 30,
  /** optional local monthly cost per host entered by the user to estimate period savings offline */
  nodeMonthlyCost: readSavedCost(),
  /** the page of the list and how many rows a page has */
  page: 1,
  pageSize: 0
});

watch(
  () => state.nodeMonthlyCost,
  value => {
    try {
      if (value === null || value === undefined) localStorage.removeItem(COST_KEY);
      else localStorage.setItem(COST_KEY, String(value));
    } catch {
      // ignore storage errors
    }
  }
);

export function useOverprovisionListState() {
  return state;
}
