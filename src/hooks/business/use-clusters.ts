import { computed, ref } from 'vue';
import { fetchGetClusters } from '@/service/api';

/**
 * The registered clusters, for the pages that list modules. Two clusters may each have a module of the same name, so a module is named with its cluster wherever it is listed once there is
 * more than one cluster, and a list of modules can be narrowed to one. A module that names no cluster is in the default cluster.
 */
const clusters = ref<Api.Cluster.Cluster[]>([]);
let loading: Promise<void> | null = null;
let loadedAt = 0;
/** how long the list is kept before a page asks for it again */
const KEEP_MS = 30_000;

export function useClusters() {
  async function loadClusters(force = false) {
    if (!force && loading && Date.now() - loadedAt < KEEP_MS) {
      await loading;
      return clusters.value;
    }
    loadedAt = Date.now();
    loading = (async () => {
      const { data } = await fetchGetClusters();
      clusters.value = data?.list ?? [];
    })();
    await loading;
    return clusters.value;
  }

  const defaultCluster = computed(() => clusters.value.find(item => item.is_default)?.name ?? '');
  /** more than one cluster: modules are named with theirs */
  const multiple = computed(() => clusters.value.length > 1);
  /** the name of the cluster of a module (the default cluster's for one that names none) */
  const nameOf = (cluster: string | null | undefined) => cluster || defaultCluster.value;
  const clusterOptions = computed(() => clusters.value.map(item => ({ label: item.name, value: item.name })));
  /** a module as a person reads it: its name, with its cluster when there is more than one cluster */
  const labelOf = (name: string, cluster: string | null | undefined) =>
    multiple.value && nameOf(cluster) ? `${name} · ${nameOf(cluster)}` : name;

  return { clusters, defaultCluster, multiple, nameOf, clusterOptions, labelOf, loadClusters };
}
