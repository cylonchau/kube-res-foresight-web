declare namespace Api {
  /** the over-provisioning analysis of the modules (P10 A2): what a Pod requests against what it used, and what the use supports */
  namespace Overprovision {
    type Resource = 'cpu' | 'memory';
    type Status = 'over' | 'ok' | 'under' | 'limited' | 'unknown';
    type Grade = 'severe' | 'moderate' | 'mild' | 'reasonable' | '';
    type Level = 'high' | 'medium' | 'low';

    /** the quantiles of the use of one Pod over a window (CPU in cores, memory in bytes) */
    interface Usage {
      points: number;
      p50: number;
      p90: number;
      p95: number;
      p99: number;
      max: number;
    }

    /** one resource over one window, as it was analysed live */
    interface Result {
      resource: Resource;
      window_minutes: number;
      request: number;
      limit: number;
      /** the Requests and the Limits of all the Pods together as Prometheus has them (0 = not known): the Pods in the sum are not always the ready replicas */
      request_total: number;
      limit_total: number;
      /** where the limit comes from: a metric of the module, the module ratio of admission, or empty when not known */
      limit_from: 'metric' | 'module' | '';
      usage: Usage;
      /** over all the Pods together; absent when it could not be made */
      total?: Usage;
      /** the request each percentile asks for alone; the one that asks for the most decides the recommendation */
      candidates: Candidate[];
      /** the quantiles of the use held for sustain_minutes (what the recommended Requests and the replicas are made of), of one Pod and of the sum; absent when the use is not held */
      sustained?: Usage;
      total_sustained?: Usage;
      sustain_minutes: number;
      /** how long the use of a Pod was above the recommended Requests and above the Requests it has now (the raw points) */
      exceed_suggested?: Exceed;
      exceed_now?: Exceed;
      coverage: number;
      expected_points: number;
      /** the share of the window that must have data for a suggestion (the module's own, else the system's), 0 to 1 */
      coverage_needed?: number;
      /** made on less of the window than the system asks for, because the module asked for less: fit to raise a request, not to lower one */
      provisional?: boolean;
      /** the request the use supports (one Pod), with or without a request to compare with; 0 when none is made */
      suggested: number;
      /** what the use asks of the request by the bands (before it is kept, lowered or raised by the verdict); 0 when none is made */
      needed: number;
      /** the limit that goes with it: the P99 with the headroom, never below the suggested request */
      suggested_limit: number;
      /** the use of each percentile as a share of the request (0 to 1 and over); absent when there is no request */
      shares?: Usage;
      ratio: number;
      numerator: number;
      denominator: number;
      reclaimable: number;
      status: Status;
      grade: Grade;
      confidence: Level;
      risk: Level;
      throttle: number;
      oom_kills: number;
      oom_working_set: number;
      reasons: string[];
      formula: string;
      formula_version: string;
    }

    interface Chart {
      resource: Resource;
      step_seconds: number;
      ts: number[];
      value: number[];
      request: number;
      suggested: number;
      /** the use of all the replicas together over the window (the sum over the Pods) */
      total_ts: number[];
      total: number[];
      /** the replicas now: the request and the suggestion of one Pod times this are drawn against the total */
      replicas: number;
    }

    interface JVM {
      expected: boolean;
      present: boolean;
      heap_used?: Usage;
      heap_max?: Usage;
      nonheap_used?: Usage;
      /** what the JVM asked the system for: shown next to the use, never taken for the memory of the container */
      heap_committed?: Usage;
      nonheap_committed?: Usage;
      nonheap_max?: Usage;
      gc_count?: Usage;
      gc_pause?: Usage;
      working_set_p99: number;
      hints: string[];
      /** the heap pressure of the module (0 = the rule is off), the P99 heap used over the heap maximum and the score they come to (100 x (1 - ratio / threshold)) */
      threshold: number;
      ratio?: number;
      score: number;
      scored: boolean;
    }

    /** what the kills did to the memory recommendation: it is not below the floor, and no replica is taken away */
    interface OOMProtection {
      kills: number;
      period_minutes: number;
      working_set: number;
      uplift: number;
      request: number;
      floor: number;
      need_before: number;
      floor_raised: boolean;
      replicas_held: boolean;
    }

    /** what the OOM metric says over the window: the kills, the moments and the score */
    interface OOM {
      configured: boolean;
      kills: number;
      /** how many moments the kills were at; events lists the newest of them */
      moments: number;
      events: Array<{ ts: number; count: number }>;
      lookback_days: number;
      protection?: OOMProtection;
      score_on: boolean;
      weight: number;
      score: number;
    }

    /** what is asked of one percentile against the request: the share it takes at the recommended request, and the range of shares that is reasonable */
    interface Band {
      target: number;
      low: number;
      high: number;
    }

    /** the numbers of the verdict (shares are 0 to 1) */
    interface ModuleCoefficients {
      /** the capacity reserve coefficient in force (1 when the module sets none) and whether it is set */
      capacity_reserve: number;
      capacity_reserve_set: boolean;
      headroom: number;
      oom_uplift: number;
    }

    interface Params {
      p90: Band;
      p95: Band;
      p99: Band;
      limit_factor: number;
      cpu_limit_factor: number;
      memory_limit_factor: number;
      cpu_request_headroom: number;
      memory_request_headroom: number;
      oom_uplift: number;
      throttle_limit: number;
      baseline_minutes: number;
      severe: number;
      moderate: number;
      coverage_high: number;
      coverage_mid: number;
      peak_near_limit: number;
      sustain_minutes: number;
    }

    /** the constraints the module sets on its replicas in module management (0 = not set) */
    interface ReplicaLimits {
      min: number;
      max: number;
      scale_up_step: number;
      scale_down_step: number;
    }

    /** what one resource asks of the number of replicas when the Pod keeps the Requests it has */
    interface ReplicaPart {
      name: string;
      /** the sum of the use of all the Pods at that percentile */
      total: number;
      /** the share of the Requests of a Pod the percentile is wanted to take */
      target: number;
      needed: number;
      /** the sum as it was measured at the percentile (total is the sum as it counts, held for the sustain window) */
      raw: number;
      /** whether the part counted in the plan it is in */
      counted: boolean;
    }

    interface Exceed {
      level: number;
      /** the share of the points above the level, the number of separate stretches and the longest in minutes */
      share: number;
      events: number;
      longest_minutes: number;
    }

    /** what one percentile asks of the request on its own (use at the percentile / the share it is wanted to take, then the floors, rounded) and the Limits that goes with it */
    interface Candidate {
      name: 'P90' | 'P95' | 'P99';
      use: number;
      target: number;
      needed: number;
      suggested: number;
      suggested_limit: number;
      decides: boolean;
    }

    interface ReplicaNeed {
      resource: string;
      needed: number;
      /** what the use asks for before it is rounded up to whole replicas (absent in a result stored before it was kept) */
      exact?: number;
      request: number;
      limit: number;
      parts: ReplicaPart[];
      limit_needed: number;
      formula: string;
    }

    /** the recommendation of the replicas for the Pod the module has now: the other way to the same use (the Pod spec stays, the replicas move) */
    interface ReplicaPlan {
      /** the replicas the cluster has now (0 = not known) */
      current: number;
      /** the recommended number (0 = no plan), and the number the use asks for before the floor, the step and the guards */
      needed: number;
      /** the count one action of the operator reaches: needed held to the pace of the module (differs from needed only while the pace holds it back) */
      this_round?: number;
      raw: number;
      direction: 'out' | 'in' | 'same' | 'unknown';
      /** needed - current (negative: fewer), and its share of the replicas now */
      delta: number;
      share: number;
      binding: string;
      resources: ReplicaNeed[];
      /** what to change first: the replicas, the Pod spec (when the replicas cannot do it) or nothing */
      primary: 'replicas' | 'config' | 'none';
      /** the constraints of the module the plan was held to */
      limits: ReplicaLimits;
      reasons: string[];
      formula: string;
      /** the percentiles the plan was made of: empty for the three together, or P90, P95, P99 alone */
      caliber?: string;
      /** the plan made of one percentile at a time (only on the plan of the three together) */
      by_caliber?: Record<string, ReplicaPlan>;
    }

    interface Window {
      label: string;
      window_minutes: number;
      cpu: Result | null;
      memory: Result | null;
      replica_plan?: ReplicaPlan | null;
      load_profile?: LoadProfile | null;
    }

    /** the replicas one hour of the day asks for (the hour is in the module's time zone) */
    interface HourNeed {
      hour: number;
      /** the replicas the use of this hour asks for (an estimate, from the P95 of the use and the Requests of a Pod) */
      need: number;
      cpu: number;
      memory: number;
      /** the replicas the workload really had in this hour of the day: the median of the samples of the replicas metric (0 = none measured); min, max and the sample count behind it */
      actual?: number;
      actual_min?: number;
      actual_max?: number;
      actual_samples?: number;
    }

    /** which hours of the day are the busy ones: the replicas each hour asks for at the P95 of its own use, over every day of the period */
    interface LoadProfile {
      /** how many hours asked for a count outside the module's least and most replicas and were held to it */
      bounded?: number;
      days: number;
      target: number;
      percentile: number;
      normal: number;
      peak: number;
      hours: HourNeed[];
      peak_hours: number[];
      above: { level: number; share: number; events: number; longest_minutes: number } | null;
      resource: string;
      saved: number;
      /** the measured replicas: the middle one and the largest of the 24 hours (0 when the module has no replicas metric or it returned nothing), the hours that have a figure, the samples they are made of and the metric they are from */
      actual_normal?: number;
      actual_peak?: number;
      actual_hours?: number;
      actual_samples?: number;
      actual_source?: string;
      /** the measured replicas of each of the last 24 hours (0 = none) */
      recent_replicas?: number[];
      /** the use itself over the last 24 hours (whole hours, the last one cut at now), in cells of cell_seconds: the mean use of all the Pods, -1 where a cell has none */
      recent?: RecentLoad[];
      recent_start?: number;
      /** the hour of the day of each of the 24 hours, in the module's time zone */
      recent_hours?: number[];
      cell_seconds?: number;
    }

    /** the use of all the Pods of one resource over the last day; capacity is what the normal count of replicas carries (a cell above it is a high load) */
    interface RecentLoad {
      resource: 'cpu' | 'memory';
      capacity: number;
      values: number[];
    }

    /** the resource class of the module and the node pool recommended for it */
    /** the resource class at one basis and the pool recommended for it (absent when no pool is switched on) */
    interface ClassAdvice extends Api.Forecast.ModuleClass {
      pools?: Api.Forecast.NodePoolChoice;
    }

    /** the advice at the basis of the module, and at each of the four bases */
    interface NodeAdvice extends ClassAdvice {
      by_caliber: Record<Api.Forecast.ClassCaliber, ClassAdvice>;
    }

    interface Detail {
      replica_guard?: Api.Rule.ReplicaGuard;
      /** the basis of the recommendation mode of the module ('' = MAX) */
      caliber: string;
      node?: NodeAdvice;
      module_id: number;
      /** the cluster of the module (empty: the default cluster) */
      cluster?: string;
      name: string;
      namespace: string;
      workload_kind: string;
      workload: string;
      replicas: number;
      /** where the replicas now come from: what the workload is set to in Kubernetes (read by the operator), the replicas metric of Prometheus, or the newest sample stored of it; empty when there is none */
      /** the coefficients of the module in module management (the card of the capacity reserve coefficient shows them) */
      coefficients?: ModuleCoefficients;
      /** which workload this is in the cluster, as the operator last reported it: the cluster, the namespace, the kind and name and its Pods by name; absent when it never did */
      identity?: WorkloadIdentity;
      replicas_from?: 'kubernetes' | 'prometheus' | 'estimated' | 'stored' | '';
      /** how many of them are ready (when they come from Kubernetes) */
      replicas_ready?: number;
      /** the Pods that are not ready, the Pods that exist (more than the replicas while a rollout runs old and new side by side) and whether a rollout is under way */
      replicas_abnormal?: number;
      replicas_pods?: number;
      replicas_updating?: boolean;
      /** why Kubernetes could not give the replicas (no_operator, stale, missing, error), and the newest figure of Prometheus when it was set aside as a rollout's */
      replicas_why?: string;
      /** where the Requests and the Limits of a Pod come from: the Pod template Kubernetes has, or worked out of the sums of Prometheus */
      pod_spec_from?: 'kubernetes' | 'estimated' | '';
      replicas_latest?: number;
      /** when they were measured (unix seconds), and the fewest and the most of the recommendation period */
      replicas_at?: number;
      replicas_min?: number;
      replicas_max?: number;
      at: string;
      windows: Window[];
      /** the analysis over the recommendation period (a system parameter, apart from the window): the verdict and the recommended Requests and Limits are its */
      recommend?: Window;
      params?: Params;
      jvm?: JVM;
      oom?: OOM;
      charts?: Chart[];
      metrics: MetricStat[];
      /** where the figures were read: the Prometheus data source and the query of each metric with what came of it */
      datasource: { id: number; name: string };
      queries: LiveQuery[];
      /** the time limit of the request stopped some of the queries (skipped counts them); the others are complete */
      partial: boolean;
      skipped: number;
    }

    interface WorkloadIdentity {
      cluster: string;
      namespace: string;
      kind: string;
      name: string;
      pods: Array<{ name: string; node?: string; phase?: string; ready: boolean; restarts: number }>;
      observed_at: number;
      missing?: boolean;
    }

    /** one run of the periodic AI advice; output is the report, only on the newest report that was made */
    interface AdviceRun {
      id: number;
      status: 'running' | 'success' | 'failed' | string;
      started_at: string;
      finished_at: string | null;
      error?: string;
      output?: string;
      tools?: string;
    }

    /** the periodic AI advice of the resource dashboard: its task (null when it is not switched on), the newest report that was made, and the newest run of any outcome */
    interface AiAdvice {
      task: {
        id: number;
        name: string;
        schedule: string;
        enabled: boolean;
        lang: string;
        next_run_at: string | null;
        last_run_at: string | null;
        last_status: string;
        last_error: string;
      } | null;
      report: AdviceRun | null;
      last: AdviceRun | null;
    }

    /** the query sent to Prometheus for one metric of the module */
    interface LiveQuery {
      key: string;
      name: string;
      kind: string;
      group: string;
      level: string;
      unit: string;
      query: string;
      /** what the query answers: one Pod or all the replicas together */
      per: 'pod' | 'total';
      /** the metric template the query comes from, and whether the metric is only shown (no weight, no algorithm) */
      template: string;
      display: boolean;
      /** a warning about a query that ran all the same: it looks like the wrong one */
      note?: string;
      /** the step of the range query: the figures are made of one sample for each step */
      step: string;
      /** how many samples the query answered */
      points: number;
      error?: string;
      skipped?: boolean;
    }

    /** another metric the module has set up (container, JVM, throttling, OOM ...), over the window */
    interface MetricStat {
      key: string;
      name: string;
      kind: string;
      group: 'container' | 'jvm' | 'throttle' | 'oom' | 'other';
      level: string;
      unit: string;
      points: number;
      latest: number;
      p50: number;
      p90: number;
      p95: number;
      p99: number;
      max: number;
      /** a metric that is only shown: no weight, no algorithm */
      display: boolean;
      /** the series over the window (of one Pod where the metric is of Pods), thinned to what a chart draws */
      ts?: number[];
      value?: number[];
    }

    /** where the text of a query of the cluster comes from: a metric mapping of the data source, the system parameter, or the default */
    type QuerySource = 'mapping' | 'parameter' | 'default' | 'none';

    /** a query sent for the cluster or the nodes, with what it answered */
    interface ClusterQuery {
      name: string;
      title: string;
      /** the metric kind of the metric mapping that replaces it */
      kind: string;
      query: string;
      source: QuerySource;
      mapping?: string;
      mapping_id?: number;
      value?: number;
      error?: string;
    }

    /** what the cluster has to give, has given out and uses, asked of the Prometheus data source now */
    interface Cluster {
      datasource: { id: number; name: string };
      at: string;
      nodes: number;
      nodes_ready: number;
      pods: number;
      allocatable_cpu: number;
      allocatable_memory: number;
      requested_cpu: number;
      requested_memory: number;
      used_cpu: number;
      used_memory: number;
      /** the PromQL that was sent */
      queries: ClusterQuery[];
      notes: string[];
      /** some figure has a metric mapping in the data source */
      configured: boolean;
      /** the metric kinds with no mapping in the data source */
      missing: string[];
      /** set when the cluster could not be read at all: no_datasource or unreachable */
      reason?: 'no_datasource' | 'unreachable';
      message?: string;
    }

    /** one managed cluster: a Prometheus data source that has cluster metric templates declared */
    interface ClusterEntry {
      datasource_id: number;
      name: string;
      enabled: boolean;
      /** how many of the cluster metric kinds have a template on the data source, of how many there are */
      declared: number;
      total: number;
      missing: string[];
      /** the data source the system parameter cluster.datasource_id names */
      primary: boolean;
    }

    interface ClusterList {
      count: number;
      clusters: ClusterEntry[];
    }

    interface UsageWindow {
      limit_total?: number;
      limit_pod?: number;
      resource: 'cpu' | 'memory';
      minutes: number;
      total: number | null;
      pod: number | null;
      total_points: number;
      pod_points: number;
      step: number;
    }

    /** the requests and limits of one Pod of a module (CPU in cores, memory in bytes), as Prometheus answered; null where it did not, and errors says why */
    interface ModuleResources {
      module_id: number;
      cpu_request: number | null;
      cpu_limit: number | null;
      memory_request: number | null;
      memory_limit: number | null;
      errors: Record<string, string>;
      /** where each figure was read: "kubernetes" (the Pod template) or "prometheus" */
      sources: Record<string, 'kubernetes' | 'prometheus'>;
      /** the resource class of the module at its basis, the one every page shows, and the same at each of the four bases */
      class: Api.Forecast.ModuleClass;
      classes?: Record<Api.Forecast.ClassCaliber, Api.Forecast.ModuleClass>;
      /** the module is still being read and nothing of it is known yet */
      pending?: boolean;
      /** when the figures were read */
      read_at?: string;
    }

    interface ResourceList {
      at: string;
      rows: ModuleResources[];
      /** how many modules are still being read: ask again for them */
      pending: number;
    }

    interface ImpactNodes {
      total: number;
      ready: number;
      observed_at?: string;
      alloc_cpu_milli: number;
      alloc_memory_bytes: number;
      req_cpu_milli: number;
      req_memory_bytes: number;
      avg_alloc_cpu_milli: number;
      avg_alloc_memory_bytes: number;
      has_trend: boolean;
      start_total: number;
      observed_delta: number;
    }

    interface ImpactTotals {
      modules: number;
      active_modules: number;
      scale_up_count: number;
      scale_down_count: number;
      pods_added: number;
      pods_reduced: number;
      net_pods_reduced: number;
      saved_cpu_milli: number;
      saved_memory_bytes: number;
      estimated_nodes_reduced: number;
    }

    interface ModuleImpactRow {
      module_id: number;
      cluster: string;
      name: string;
      namespace: string;
      workload_kind: string;
      workload: string;
      scale_up_count: number;
      scale_down_count: number;
      pods_added: number;
      pods_reduced: number;
      net_pods_reduced: number;
      node_share_per_pod: number;
      pod_cpu_milli: number;
      pod_memory_bytes: number;
      saved_cpu_milli: number;
      saved_memory_bytes: number;
      estimated_nodes_reduced: number;
      last_action?: string;
      last_at?: string;
      last_from?: number;
      last_to?: number;
    }

    interface ResourceImpact {
      days: number;
      since: string;
      at: string;
      cluster?: string;
      nodes: ImpactNodes;
      totals: ImpactTotals;
      modules: ModuleImpactRow[];
    }
  }
}
