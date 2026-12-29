import { request } from '../request';
import { type UntilAnsweredOptions, untilAnswered } from '../request/pending';

const base = '/api/v1';

/** one module analysed live over a window, or over a custom range (RFC 3339), read from Prometheus, with its chart series, JVM metrics and the query of each metric */
export function fetchGetModuleOverprovision(
  id: number,
  params: { window?: string; from?: string; to?: string },
  wait?: UntilAnsweredOptions
) {
  // a module that cannot be read is told on the page, in its place, with a retry; a read that Prometheus makes long is worked out by the platform on its own and asked
  // for again until it is there (202), not waited for in one request that a gateway cuts
  return untilAnswered(
    () =>
      request<Api.Overprovision.Detail>({
        url: `${base}/modules/${id}/overprovision`,
        method: 'get',
        params,
        headers: { 'X-Silent-Error': '1' }
      }),
    { retryGatewayCut: true, ...wait }
  );
}

/** what the cluster of the data source of a module has to give and has given out (nodes, allocatable, the requests of the Running Pods), read live */
export function fetchGetOverprovisionCluster(datasourceId?: number, wait?: UntilAnsweredOptions) {
  // a cluster that cannot be read is told on the page, in its place, and not by a message over everything
  return untilAnswered(
    () =>
      request<Api.Overprovision.Cluster>({
        url: `${base}/overprovision/cluster`,
        method: 'get',
        params: { datasource_id: datasourceId },
        headers: { 'X-Silent-Error': '1' }
      }),
    { retryGatewayCut: true, ...wait }
  );
}

/** the clusters the platform manages (the data sources that have cluster metric templates declared) and how many there are */
export function fetchGetOverprovisionClusters() {
  return request<Api.Overprovision.ClusterList>({
    url: `${base}/overprovision/clusters`,
    method: 'get',
    headers: { 'X-Silent-Error': '1' }
  });
}

/**
 * the requests and limits of one Pod of every module, asked of Prometheus: what has been read is answered at once, the modules still being read are marked pending (`pending` counts them)
 * and are in a later answer
 */
export function fetchGetOverprovisionResources() {
  return request<Api.Overprovision.ResourceList>({
    url: `${base}/overprovision/resources`,
    method: 'get',
    headers: { 'X-Silent-Error': '1' }
  });
}

/** cluster hosts, module scaling pods added/reduced, and estimated equivalent host reduction over a window */
export function fetchGetOverprovisionImpact(params: { days?: number; cluster?: string; summary?: boolean }) {
  return request<Api.Overprovision.ResourceImpact>({
    url: `${base}/overprovision/impact`,
    method: 'get',
    params,
    headers: { 'X-Silent-Error': '1' }
  });
}

/** the periodic AI advice of the dashboard: the task, the newest report and the newest run (a failed one is seen beside the report before it) */
export function fetchGetAiAdvice() {
  return request<Api.Overprovision.AiAdvice>({
    url: `${base}/overprovision/ai-advice`,
    method: 'get',
    headers: { 'X-Silent-Error': '1' }
  });
}

/** switches the periodic advice on (one task for the platform, every day at 8) */
export function fetchEnableAiAdvice(lang: string) {
  return request<Api.Overprovision.AiAdvice>({
    url: `${base}/overprovision/ai-advice/enable`,
    method: 'post',
    data: { lang }
  });
}

/** queues a run of the advice task now */
export function fetchRunAiAdvice() {
  return request<string>({ url: `${base}/overprovision/ai-advice/run`, method: 'post' });
}

/** Read scheduled evidence, or run one isolated sample on explicit user request. */
export function fetchReplicaAnalysis(id: number, preview = false) {
  return request<{
    mode: number;
    issue?: string;
    guard?: Api.Rule.ReplicaGuard;
    published_spec?: {
      cpu_milli?: number;
      memory_bytes?: number;
      cpu_limit_milli?: number;
      memory_limit_bytes?: number;
    };
    execution?: Api.Rule.Execution;
    preview: boolean;
  }>({
    url: `${base}/modules/${id}/overprovision`,
    method: 'get',
    params: { view: preview ? 'preview_guard' : 'replica_guard' }
  });
}

export function fetchRecentUsage(id: number) {
  return request<{
    at: number;
    replicas?: number;
    replicas_at?: number;
    samples?: Api.Overprovision.UsageWindow[];
    windows: Api.Overprovision.UsageWindow[];
  }>({
    url: `${base}/modules/${id}/overprovision`,
    method: 'get',
    params: { view: 'recent_usage' }
  });
}
