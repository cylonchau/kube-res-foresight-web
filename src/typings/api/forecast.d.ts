declare namespace Api {
  namespace Forecast {
    /** the key of a metric source of a module: its kind, then kind_2 ... for further sources of the same kind */
    type Metric = string;
    /** how the sources of one resource are combined: weighted mean, the largest, the sum, or the one with the lowest priority number */
    type CombineMode = 'weighted' | 'max' | 'sum' | 'primary';
    type MetricKind =
      | 'cpu'
      | 'memory'
      | 'gpu'
      | 'gpu_memory'
      | 'rps'
      | 'replicas'
      | 'network_rx'
      | 'network_tx'
      | 'custom'
      | AuxMetric;
    type MetricCategory = 'cpu' | 'memory' | 'gpu' | 'network' | 'other';
    /** avg, max, min, last, sum, or a percentile p<number> (p40, p95, p99.9) */
    type SourceAggregation = string;
    type SourceMissing = 'interpolate' | 'forward_fill' | 'zero' | 'skip';
    type SourceResource = 'cpu' | 'memory' | 'gpu' | 'replicas' | 'signal';
    /** avg, max, sum, last, or a percentile p<number>: any level above 0 and below 100 (p40, p41, p95, p99.9) */
    type SourceStat = string;
    type SourceBasis = 'forecast' | 'history';
    type MaxReplicasMode = 'fixed' | 'dynamic';
    type ReplicaMode = 'fixed' | 'dynamic';
    type CapacityMode = 'manual' | 'estimate';
    /** one acceptance figure of the prediction delay, with its target and whether it passes */
    interface DelayIndicator {
      key:
        | 'timely_rate'
        | 'late_p90_seconds'
        | 'emergency_share'
        | 'peak_under_p90'
        | 'reach_over_lead'
        | 'decision_wait_seconds';
      unit: 'ratio' | 'seconds';
      /** the level (0..1) of an indicator that is a percentile, as set by the system parameter */
      percentile?: number;
      op: '>=' | '<=';
      target: number;
      value: number;
      samples: number;
      verdict: 'pass' | 'fail' | 'insufficient';
      note: string;
    }

    interface DelayReport {
      module_id: number;
      since: string;
      hours: number;
      scaled: number;
      judged: number;
      algorithm?: string;
      verdict: 'pass' | 'fail' | 'insufficient';
      indicators: DelayIndicator[];
    }

    /** one metric of the algorithm in use, from its evaluated runs; the figures are 0 and meaningless while `enough` is false */
    interface EffectAccuracy {
      metric: string;
      runs: number;
      points: number;
      enough: boolean;
      wape: number;
      peak_under: number;
      bias: number;
      coverage: number;
    }

    interface EffectWaste {
      judged: number;
      over: number;
      under: number;
      over_replicas: number;
      under_replicas: number;
      surplus_replica_hours: number;
      enough: boolean;
      over_share: number;
      under_share: number;
      note?: string;
    }

    /** what ran against what the measured load needed: Pod-hours and the capacity SLO */
    interface EffectCapacity {
      points: number;
      covered_hours: number;
      actual_pod_hours: number;
      needed_pod_hours: number;
      surplus_pod_hours: number;
      shortfall_pod_hours: number;
      short_minutes: number;
      attainment: number;
      coverage: number;
      enough: boolean;
      /** the capacity SLO, a share */
      target: number;
      verdict: 'pass' | 'fail' | 'insufficient';
      note?: string;
    }

    interface EffectStability {
      ups: number;
      downs: number;
      reversals: number;
      recommendations: number;
      degraded: number;
      reasons: Record<string, number>;
      enough: boolean;
    }

    interface EffectAdoption {
      total: number;
      rows: Array<{ algorithm: string; count: number; share: number }>;
      enough: boolean;
    }

    interface EffectTuning {
      algorithm: string;
      tuned: number;
      failed: number;
      last_tuned_at?: string;
      age_hours?: number;
      last_failed_at?: string;
      last_failure?: string;
    }

    /** what the forecasts of a module were worth over a window; every section says whether it has enough samples */
    interface EffectReport {
      module_id: number;
      since: string;
      hours: number;
      algorithm?: string;
      accuracy: EffectAccuracy[];
      delay: DelayReport;
      waste: EffectWaste;
      capacity: EffectCapacity;
      stability: EffectStability;
      adoption: EffectAdoption;
      tuning?: EffectTuning;
    }

    /** the setting to try; a field that is left out keeps the saved value */
    interface PreviewChange {
      algorithm?: string;
      params?: Record<string, unknown>;
      headroom_ratio?: number;
      pod_capacity_rps?: number;
      min_replicas?: number;
      max_replicas?: number;
      short_term_recent_minutes?: number;
      short_term_trigger?: number;
      short_term_fade_minutes?: number;
      short_term_down_share?: number;
    }

    interface PreviewPoint {
      at: string;
      current: number;
      proposed: number;
      need: number;
    }

    interface PreviewSide {
      algorithm: string;
      under: number;
      over: number;
      under_replicas: number;
      over_replicas: number;
      risk_error: number;
      replica_hours: number;
      changes: number;
    }

    interface PreviewReport {
      module_id: number;
      since: string;
      until: string;
      hours: number;
      window_minutes: number;
      windows: number;
      skipped: number;
      current: PreviewSide;
      proposed: PreviewSide;
      points: PreviewPoint[];
      largest: PreviewPoint[];
      notes: string[];
      elapsed_ms: number;
    }

    /** the home page: the modules by what they are, the ones that need a look, and what the operator applied */
    type DashboardFlag = 'failing' | 'degraded' | 'stale' | 'no_recommendation' | 'bypass';

    /** a module whose replicas the operator changed in the window, with what it did */
    interface DashboardScaled {
      id: number;
      cluster: string;
      name: string;
      namespace: string;
      workload: string;
      ups: number;
      downs: number;
      last_at: string;
      last_action: 'ScaleUp' | 'ScaleDown';
      last_from: number;
      last_to: number;
      decision_source?: string;
    }

    interface DashboardModule {
      id: number;
      /** the cluster of the module (empty: the default cluster) */
      cluster: string;
      name: string;
      namespace: string;
      workload: string;
      mode: Mode;
      algorithm?: string;
      /** the newest recommendation: 0 and no time when there is none */
      replicas: number;
      recommended_at?: string;
      valid_until?: string;
      last_run_at?: string;
      last_error?: string;
      consecutive_failures: number;
      degraded_fields: string[];
      /** what makes the module need a look, worst first */
      flags: DashboardFlag[];
    }

    interface Dashboard {
      at: string;
      hours: number;
      /** the width of one bar of the activity chart, in hours */
      bucket_hours: number;
      modules: {
        total: number;
        enabled: number;
        auto: number;
        admission: number;
        recommend: number;
        observe: number;
        predicting: number;
        bypass: number;
        attention: number;
      };
      totals: { scale_ups: number; scale_downs: number; failed_runs: number };
      attention: DashboardModule[];
      activity: Array<{ at: string; ups: number; downs: number }>;
      /** the modules the operator scaled in the window, the one scaled last first, and how many there were in all */
      scaled: DashboardScaled[];
      scaled_modules: number;
    }

    type PredictMode = 'none' | 'fixed' | 'dynamic';

    type Mode = 'observe' | 'recommend' | 'admission' | 'auto';
    type WorkloadKind = 'Deployment' | 'StatefulSet' | 'DaemonSet';

    /**
     * A module is one Kubernetes workload (namespace, kind and name). It owns the metrics to read (its sources, with
     * their thresholds), the history window and the forecast period, and the policy for applying recommendations.
     * Every enabled algorithm applies to it automatically.
     */
    interface Module {
      id: number;
      created_at: string;
      updated_at: string;
      name: string;
      description: string;
      /** made by the platform from a workload that carried the registration label: it is switched off until it has what it needs */
      auto_registered?: boolean;
      /** what such a module still lacks before it may be switched on: max_replicas, replica_bounds, metric_sources (empty when it may be) */
      enable_blockers?: string[] | null;
      /** the registered cluster the workload is in; empty is the default cluster */
      cluster: string;
      enabled: boolean;
      mode: Mode;
      /** the prediction of the module: off until switched on; none runs on the fixed default configuration, fixed on one algorithm, dynamic on the scores */
      predict_enabled: boolean;
      predict_mode: PredictMode;
      predict_algorithm: string;
      namespace: string;
      workload_kind: WorkloadKind;
      workload: string;
      /** optional values of the {{service}} and {{container}} variables of the sources' PromQL; not part of the workload identity */
      service: string;
      container: string;
      /** the history collected and trained on, and how far ahead every algorithm forecasts */
      lookback_hours: number;
      horizon_minutes: number;
      max_fill_steps: number;
      /** the sampling granularity of the dataset in seconds; 0 keeps the step of each source's query */
      step_seconds: number;
      /** the fewest points a source needs before it is forecast; 0 = what each algorithm needs */
      min_points: number;
      /** admission sets the limits of new Pods to the recommended request x this ratio; 0 leaves the limit alone */
      limit_cpu_ratio: number;
      limit_memory_ratio: number;
      /** how fast the operator moves the replicas, per direction: the most replicas per action and the wait since the last action; 0 = no limit */
      scale_up_max_step: number;
      scale_down_max_step: number;
      scale_up_cooldown_seconds: number;
      scale_down_cooldown_seconds: number;
      /** the time window the changes are counted in, the most replicas added and removed within it and the least change acted on */
      /** the statistics window of the recommendation mode in minutes; 0 follows the system */
      rec_window_minutes: number;
      /** the share of that window that must have data before the recommendation mode gives a figure, in percent; 0 follows the system */
      rec_coverage_percent: number;
      /** the resource class set on the module; '' leaves it to the calculation */
      resource_class: '' | ResourceClassName;
      /** how many of the newest steps an algorithm trains on; 0 = the whole history range */
      window_steps: number;
      /** how often the scheduler collects and forecasts the module; 0 = at every cycle of the task */
      run_interval_minutes: number;
      fallback_min_history_ratio: number;
      max_missing_ratio: number;
      /** the metric sources of the module */
      sources?: Source[];
      ttl_seconds: number;
      bypass: boolean;
      bypass_reason: string;
      min_cpu_milli: number;
      max_cpu_milli: number;
      min_memory_bytes: number;
      max_memory_bytes: number;
      min_replicas: number;
      max_replicas: number;
      fallback_cpu_milli: number;
      fallback_memory_bytes: number;
      fallback_replicas: number;
      /** 0 = the algorithm decides the replicas; a number keeps the module at that many (time windows can still change it) */
      fixed_replicas: number;
      /** whether the fixed count takes part: off, it is kept in the form and does not hold the replicas */
      fixed_replicas_enabled: boolean;
      /** the time period strategy and the metric trigger strategy are on (with the fixed count, at most one of the three is) */
      periods_enabled: boolean;
      triggers_enabled: boolean;
      /** the platform recommends a node pool for the Pod of the module */
      node_pool_enabled: boolean;
      /** the basis of the recommendation mode: '' is MAX (the largest need of P90, P95 and P99), or one percentile alone */
      rec_caliber: '' | 'P90' | 'P95' | 'P99';
      /** what the replicas and the Pod spec follow: the algorithm forecasts (the default) or the fixed formula of the resource analysis */
      decision_source: 'algorithm' | 'rule';
      headroom_ratio: number;
      pod_capacity_rps: number;
      timezone: string;
      replica_mode: ReplicaMode;
      capacity_mode: CapacityMode;
      pod_cpu_request_milli: number;
      pod_memory_request_bytes: number;
      target_utilization: number;
      rec_p90_target: number;
      rec_p95_target: number;
      rec_p99_target: number;
      rec_limit_guard: number;
      rec_protection?: string;
      rec_sustain_minutes: number;
      rec_cpu_request_headroom: number;
      rec_memory_request_headroom: number;
      rec_cpu_limit_factor: number;
      rec_memory_limit_factor: number;
      oom_calc_working_set_ratio: number;
      oom_calc_limit_ratio: number;
      oom_calc_history_ratio: number;
      floor_ratio: number;
      /** the coefficients of the CPU and memory floors: the floor held to is the floor set times it (0 = the floor as it is) */
      floor_cpu_factor: number;
      floor_memory_factor: number;
      max_shortfall: number;
      /** the lowest score an algorithm instance may have for its forecast to be used */
      min_score: number;
      min_gpu: number;
      max_gpu: number;
      fallback_gpu: number;
      oom_lookback_days: number;
      oom_memory_uplift: number;
      /** whether OOM kills lower the memory score of an algorithm (never the CPU score), and by how much of it per kill */
      oom_weight_enabled: boolean;
      oom_weight: number;
      jvm_heap_pressure: number;
      recover_cycles: number;
      /** what the module is connected to; only on the list */
      summary?: ModuleSummary;
      /** the resource class of the module at its basis, the one every page shows, and the same at each of the four bases */
      class?: ModuleClass;
      classes?: Record<ClassCaliber, ModuleClass>;
    }

    type ResourceClassName = 'cpu' | 'memory' | 'gpu' | 'balanced';
    /** the basis a resource class is worked out at */
    type ClassCaliber = 'P90' | 'P95' | 'P99' | 'MAX';

    /** the resource class of a module with what it comes from: see forecastsvc.ModuleClass */
    interface ModuleClass {
      class: '' | ResourceClassName;
      from?: 'module' | 'usage' | 'gpu_request';
      caliber: ClassCaliber;
      /** the figures of one Pod it was worked out of: the use at the percentile; for MAX the largest need of the three, from cpu_at and memory_at */
      cpu_cores?: number;
      memory_bytes?: number;
      gpu_cards?: number;
      cpu_at?: string;
      memory_at?: string;
      /** memory per core (GiB), and the thresholds: CPU-intensive below cpu_below, memory-intensive from memory_from, GPU-intensive from gpu_from cards */
      gib_per_core?: number;
      cpu_below: number;
      memory_from: number;
      gpu_from: number;
      period?: string;
      at?: string;
    }

    /** the node pool recommended for a module, or the code that says why there is none */
    interface NodePoolChoice {
      pool?: {
        pool_id: number;
        name: string;
        kind: string;
        node_selector: Record<string, string>;
        matched_nodes?: number;
      };
      code: 'picked' | 'no_class' | 'no_pool' | 'no_node' | 'unread';
      class?: '' | ResourceClassName;
      reason: string;
    }

    /** the running state of a module: see model.ModuleStateOf */
    type ModuleState =
      | 'disabled'
      | 'observe'
      | 'failing'
      | 'waiting'
      | 'expired'
      | 'degraded'
      | 'uncertain'
      | 'operator_offline'
      | 'idle'
      | 'normal';

    interface ModuleSummary {
      state: ModuleState;
      /** the figures of the newest recommendation that fell back: field -> reason code */
      degraded_fields?: Record<string, string>;
      valid_until?: string;
      replicas_source?: string;
      latest_version: number;
      latest_label: string;
      latest_at: string | null;
      degraded: boolean;
      /** JSON object: field -> reason code */
      degrade_reasons: string;
      oom_floor: boolean;
      consecutive_failures: number;
      last_error: string;
      healthy_cycles: number;
      /** the configuration the newest snapshot sets; null = that resource is not set (shown empty) */
      cpu_milli: number | null;
      memory_bytes: number | null;
      replicas: number | null;
      gpu: number | null;
      /** the replica count the operator reported last */
      actual_replicas: number | null;
      ready_replicas: number | null;
      /** where the replicas come from: the operator's last scaling report, or what it last read of the workload; the newer of the two */
      actual_from?: 'execution' | 'inventory';
      actual_at?: string;
    }

    /** the auxiliary metric kinds a source can take besides the forecast ones */
    type AuxMetric =
      | 'latency'
      | 'oom'
      | 'oom_working_set'
      | 'jvm_heap_used'
      | 'jvm_heap_max'
      | 'jvm_nonheap_used'
      | 'jvm_heap_committed'
      | 'jvm_nonheap_committed'
      | 'jvm_nonheap_max'
      | 'jvm_gc_count'
      | 'jvm_gc_pause'
      | 'jvm_threads'
      | 'k8s_cpu_requests'
      | 'k8s_cpu_limits'
      | 'k8s_mem_requests'
      | 'k8s_mem_limits'
      | 'k8s_cpu_throttle'
      | 'cpu_util'
      | 'memory_util'
      | 'gpu_util'
      | 'gpu_memory_total'
      | 'network_conn'
      | 'network_error';

    /** one constraint of the replica solver, see decision.ConstraintResult */
    interface ReplicaConstraint {
      name: 'throughput' | 'cpu' | 'memory';
      metric: string;
      needed: number;
      peak_demand: number;
      unit_capacity: number;
      uncertainty: number;
      uncertainty_source: 'measured' | 'backtest' | 'headroom';
      algorithm: string;
      borrowed?: boolean;
      formula: string;
    }

    /** the replica count one algorithm asks for, see decision.ReplicaPlan */
    interface ReplicaPlan {
      algorithm: string;
      replicas: number;
      binding: 'throughput' | 'cpu' | 'memory' | 'bounds' | 'hold';
      constraints: ReplicaConstraint[];
      skipped?: string[];
      capacity_source: 'manual' | 'estimated' | 'none';
      clamped?: boolean;
      reason: string;
    }

    interface ReplicaDetail {
      mode: ReplicaMode;
      selected?: string;
      current_replicas?: number;
      capacity: {
        source: 'manual' | 'estimated' | 'none';
        rps_per_pod: number;
        note?: string;
        samples?: number;
        used?: number;
      };
      plans: ReplicaPlan[];
      notes?: string[];
    }

    /** one quantity of a module as the forecast needs it, as it was recommended and as it runs now (see forecastsvc.NeedField) */
    interface NeedField {
      /** before the module's minimum and maximum; 0 when no forecast gave one */
      needed: number;
      recommended: number;
      current: number;
      min?: number;
      max?: number;
      /** the bound that moved needed to recommended */
      bound?: 'min' | 'max' | '';
      advice?: 'lower_min' | 'raise_max' | '';
      suggest_min?: number;
      suggest_max?: number;
      /** the Pod spec in force was kept instead of the computed value: within the change ratio, or a decrease waiting out the hold */
      held?: 'ratio' | 'hold' | '';
      /** the change ratio (percent) or the hold (hours) that kept it */
      held_limit?: number;
      /** when the spec in force last changed; a decrease waits out the hold from it */
      held_since?: string;
      /** the OOM protection raised the value (memory) */
      floored?: boolean;
    }

    interface NeedTotals {
      needed_cpu_milli: number;
      recommended_cpu_milli: number;
      current_cpu_milli: number;
      needed_memory_bytes: number;
      recommended_memory_bytes: number;
      current_memory_bytes: number;
    }

    interface NeedDetail {
      algorithm?: string;
      /** where the need comes from: the forecast, the calculation of the recommendation mode, or nothing */
      basis: 'forecast' | 'rule' | 'none' | 'strategy' | 'idle';
      /** what the current CPU and memory were read of: the workload, the calculation, or the module's settings */
      current_from?: 'kubernetes' | 'calculation' | 'module';
      replicas: NeedField;
      cpu_milli: NeedField;
      memory_bytes: NeedField;
      total: NeedTotals;
      range_note?: string;
      /** the replica need taken apart: the load now, the forecast and the margin put on it */
      parts?: NeedParts;
    }

    interface NeedPart {
      resource: string;
      unit: 'cores' | 'bytes' | 'rps';
      value: number;
      /** the replicas this figure alone would need */
      replicas: number;
      at?: string;
      note?: string;
    }

    interface NeedParts {
      current?: NeedPart;
      forecast: NeedPart & { algorithm: string; conservatism?: string };
      margin: { factor: number; source: 'measured' | 'backtest' | 'headroom' | string; replicas: number };
      per_pod: number;
      /** the utilization a Pod is counted at, and how full the running Pods are now (0 = not known) */
      target_util: number;
      current_util?: number;
    }

    /** the answer of GET /modules/:id/need */
    interface ModuleNeed {
      version?: number;
      version_label?: string;
      replica_guard?: Api.Rule.ReplicaGuard;
      need: NeedDetail;
      algorithm?: string;
      score?: number;
      degraded?: Record<string, string>;
      degrade_notes?: Record<string, string>;
      valid_until?: string;
    }

    type ModulePayload = Partial<
      Omit<Module, 'id' | 'created_at' | 'updated_at' | 'bypass' | 'bypass_reason' | 'summary' | 'sources'>
    > & { sources?: Array<SourcePayload & { name: string; kind: MetricKind; mapping_id: number }> };

    /** one metric source of a module, see model.MetricSource */
    interface Source {
      id: number;
      created_at: string;
      updated_at: string;
      module_id: number;
      key: string;
      name: string;
      kind: MetricKind;
      resource: SourceResource;
      mapping_id: number;
      priority: number;
      weight: number;
      stat: SourceStat;
      basis: SourceBasis;
      window_hours: number;
      threshold: number;
      enabled: boolean;
      remark: string;
      /** how the values are shaped into the dataset */
      scale: number;
      precision: number;
      aggregation: SourceAggregation;
      missing: SourceMissing;
      /** the dashboard reads it from Prometheus (dashboard), the history is collected from it (history), or both */
      purpose: SourcePurpose;
      /** what the query answers: one Pod, all the replicas together, or empty for what the level of the template says */
      per: SourcePer;
    }

    /** a display source is only shown and read by no algorithm; an earlier release stored dashboard, history and both */
    type SourcePurpose = 'algorithm' | 'display' | 'dashboard' | 'history' | 'both';
    type SourcePer = '' | 'pod' | 'total';

    /** a source of a dataset with what the page shows: its category, the query behind it and the grid it is sampled on */
    interface DatasetSource extends Source {
      category: MetricCategory;
      mapping_name: string;
      query: string;
      unit: string;
      /** the level of the mapping's query: workload, pod, container, ... */
      level: string;
      datasource_id: number;
      datasource_name: string;
      query_step_seconds: number;
      step_seconds: number;
    }

    /** a PromQL written for a source: the mapping is created together with it */
    interface CustomQuery {
      datasource_id: number;
      query: string;
      level?: string;
      unit?: string;
      step_seconds?: number;
    }

    interface DatasetCatalogKind {
      kind: MetricKind;
      unit: string;
      resource: SourceResource;
      basis: SourceBasis;
      missing: SourceMissing;
      auxiliary: boolean;
      unit_is_not_fixed: boolean;
    }

    interface DatasetCatalog {
      categories: Array<{ id: MetricCategory; kinds: DatasetCatalogKind[] }>;
      aggregations: SourceAggregation[];
      missing: SourceMissing[];
      steps_seconds: number[];
      max_step_seconds: number;
      periods: string[];
    }

    /** what an enabled algorithm needs of the dataset of a module on the grid of one source */
    interface Requirement {
      algorithm_id: string;
      metric: string;
      step_seconds: number;
      min_samples: number;
      required_seconds: number;
      available_steps: number;
      module_min_points: number;
      horizon_steps: number;
      ok: boolean;
      reason?: string;
    }

    interface SourcePayload {
      name?: string;
      kind?: MetricKind;
      resource?: SourceResource;
      mapping_id?: number;
      priority?: number;
      weight?: number;
      stat?: SourceStat;
      basis?: SourceBasis;
      window_hours?: number;
      threshold?: number;
      enabled?: boolean;
      remark?: string;
      scale?: number;
      precision?: number;
      aggregation?: SourceAggregation;
      missing?: SourceMissing;
      purpose?: SourcePurpose;
      per?: SourcePer;
      custom?: CustomQuery;
    }

    /** one target of a batch copy: what was taken and left, or why it was not done */
    interface BatchCopyRow {
      id: number;
      name: string;
      ok: boolean;
      error?: string;
      result?: { copied: string[]; skipped: Array<{ what: string; reason: string }> };
    }

    interface BatchCopyResult {
      results: BatchCopyRow[];
      copied: number;
      failed: number;
    }

    interface ModuleList {
      list: Module[];
      total: number;
    }

    interface ModuleSearchParams {
      page: number;
      page_size: number;
      keyword?: string;
      /** only the modules of this cluster (the default cluster's name also holds the modules that name none) */
      cluster?: string;
      namespace?: string;
      mode?: Mode;
      enabled?: boolean;
    }

    interface ParamSpec {
      name: string;
      type: 'int' | 'float' | 'bool' | 'string';
      required: boolean;
      default?: number | boolean | string;
      min?: number;
      max?: number;
      enum?: string[];
      unit?: string;
      description: string;
      /** the description in English of a built-in algorithm's parameter */
      description_en?: string;
    }

    interface AlgorithmDefinition {
      id: string;
      category: string;
      version: string;
      impl_version: string;
      baseline: boolean;
      description: string;
      /** the calculation in words and as a formula: what is done with the history to get a forecast */
      method?: string;
      complexity: string;
      min_history: string;
      /** the same words in the other language, for the built-in algorithms */
      description_en?: string;
      method_en?: string;
      complexity_zh?: string;
      min_history_zh?: string;
      /** whether the algorithm reads the other sources it takes part in as covariates */
      covariates: boolean;
      params: ParamSpec[];
      /** an algorithm written on the pages as a formula; the rest are Go implementations registered with the platform */
      custom: boolean;
      formula?: string;
      recursive?: boolean;
      min_samples?: number;
      /** the built-in algorithm a variant is derived from */
      base?: string;
    }

    /**
     * An algorithm of the catalog with its platform-wide setting: the definition (and its parameter schema) and how it
     * runs for every module. There is one per catalog algorithm; an enabled one is applied to every module automatically.
     */
    /** how far an algorithm has got into the pipeline: loaded and enabled, and what its latest run did */
    interface AlgorithmRuntime {
      state: 'disabled' | 'invalid' | 'waiting' | 'running' | 'skipped' | 'failed';
      reason?: string;
      runs: number;
      last_run_at: string | null;
      last_status?: string;
    }

    interface Algorithm extends AlgorithmDefinition {
      runtime: AlgorithmRuntime;
      /** builtin: Go code; variant: a built-in algorithm under another id with its own parameter values; formula: written on the pages */
      origin: 'builtin' | 'variant' | 'formula';
      enabled: boolean;
      note: string;
      /** the parameter values in force (defaults filled in) */
      values: Record<string, unknown>;
      weight: number;
      train_budget_seconds: number;
      promote_min_points: number;
      promote_min_improvement: number;
      promote_peak_tolerance: number;
      updated_at: string;
    }

    /** one parameter of a custom algorithm */
    interface ParamSchemaItem {
      name: string;
      type: 'int' | 'float' | 'bool';
      required?: boolean;
      default?: number | boolean;
      min?: number;
      max?: number;
      unit?: string;
      description: string;
    }

    interface AlgorithmCreatePayload {
      id: string;
      category?: string;
      description?: string;
      /** a formula algorithm gives the formula and its schema; a variant gives the built-in algorithm it derives from */
      formula?: string;
      base?: string;
      param_schema?: ParamSchemaItem[];
      min_samples?: number;
      recursive?: boolean;
      enabled?: boolean;
      params?: Record<string, unknown>;
      weight?: number;
    }

    interface FormulaCheckPayload {
      formula: string;
      param_schema: ParamSchemaItem[];
      min_samples: number;
      recursive: boolean;
      params?: Record<string, unknown>;
      horizon?: number;
    }

    interface FormulaCheckResult {
      ok: boolean;
      error?: string;
      history?: number[];
      forecast?: number[];
      step_seconds?: number;
    }

    interface FormulaHelp {
      functions: string[];
      variables: string[];
    }

    interface TrainingSummary {
      /** how many hours back the counts read when the request gave no start (the platform chose it); 0 when it did */
      window_hours?: number;
      total: number;
      ok: number;
      skipped: number;
      failed: number;
      avg_duration_ms: number;
      last_at: string | null;
      algorithms: Array<{
        algorithm_id: string;
        ok: number;
        skipped: number;
        failed: number;
        avg_duration_ms: number;
        last_at: string | null;
        last_status: string;
        reasons: TrainingReasonCount[];
      }>;
      reasons: TrainingReasonCount[];
    }

    interface TrainingPoint {
      time: string;
      value: number;
    }

    /** what a training record worked on: the stored samples of its window and the forecast it wrote */
    interface TrainingData {
      unit: string;
      input: TrainingPoint[];
      forecast: TrainingPoint[];
    }

    interface TrainingReasonCount {
      status: string;
      reason: string;
      count: number;
    }

    /** the record of one run of an algorithm on a source of a module: what it read, with which parameters, and how it ended */
    interface TrainingRun {
      id: number;
      created_at: string;
      module_id: number;
      metric: string;
      algorithm_id: string;
      impl_version: string;
      model_version: string;
      params: string;
      formula: string;
      param_schema: string;
      status: 'ok' | 'skipped' | 'failed';
      reason: string;
      samples: number;
      step_seconds: number;
      horizon_steps: number;
      points: number;
      window_start: string | null;
      window_end: string | null;
      duration_ms: number;
      covariates: string;
      dropped_covariates: string;
      prediction_time: string;
    }

    interface AlgorithmSearchParams {
      page: number;
      page_size: number;
      keyword?: string;
      category?: string;
      enabled?: boolean | string;
      /** the part of the catalog: the algorithms, the model services, or (left out) both */
      scope?: 'algorithms' | 'models';
    }

    interface AlgorithmPayload {
      /** a custom algorithm only: its formula, parameter schema, minimum history and category */
      formula?: string;
      param_schema?: ParamSchemaItem[];
      min_samples?: number;
      recursive?: boolean;
      category?: string;
      description?: string;
      enabled?: boolean;
      params?: Record<string, unknown>;
      weight?: number;
      train_budget_seconds?: number;
      promote_min_points?: number;
      promote_min_improvement?: number;
      promote_peak_tolerance?: number;
    }

    interface Period {
      id: number;
      module_id: number;
      name: string;
      enabled: boolean;
      priority: number;
      weekdays: number;
      start_minute: number;
      end_minute: number;
      abs_start: string | null;
      abs_end: string | null;
      cpu_milli: number;
      memory_bytes: number;
      replicas: number;
      /** how replicas acts: fixed number, at least, or at most */
      replica_mode: 'fixed' | 'min' | 'max';
      remark: string;
    }

    type PeriodPayload = Partial<Omit<Period, 'id' | 'module_id'>>;

    /** a metric trigger of a module (one of its strategies): while the metric stands on the wrong side of the threshold the replicas are raised, lowered or set */
    interface Trigger {
      id: number;
      module_id: number;
      name: string;
      enabled: boolean;
      priority: number;
      /** how much the trigger counts when triggers that scale out and triggers that scale in fire together (1 = one) */
      weight: number;
      /** the key of a metric source of the module, or jvm_heap_pressure */
      metric: string;
      stat: 'last' | 'avg' | 'max' | 'min' | 'p90' | 'p95' | 'p99';
      window_minutes: number;
      operator: 'gt' | 'gte' | 'lt' | 'lte';
      threshold: number;
      action: 'scale_up' | 'scale_down' | 'set';
      /** replicas / percent of the replicas that run / proportional: the count is worked out of the metric (running x value / threshold), at most `amount` replicas away */
      unit: 'replicas' | 'percent' | 'proportional';
      amount: number;
      /** the days (a bit mask, 0 = every day) and the minutes of the day the trigger is in force; equal minutes = all day */
      weekdays: number;
      start_minute: number;
      end_minute: number;
      remark: string;
    }

    type TriggerPayload = Partial<Omit<Trigger, 'id' | 'module_id'>>;

    /** the capacity of one Pod of a module, with the state of each figure (nothing but ready carries a number) */
    type CapacityState = 'ready' | 'not_set' | 'no_source' | 'no_history' | 'insufficient' | 'error';

    interface CapacityReport {
      mode: CapacityMode;
      state: CapacityState;
      value: number;
      note?: string;
      manual: number;
      estimate: number;
      estimate_state: CapacityState;
      estimate_note?: string;
      samples: number;
      used: number;
      lookback_days: number;
      busy_share: number;
      min_samples: number;
      rule?: string;
      reserve: number;
      reserve_set: boolean;
      pod_cpu_request_milli: number;
      pod_memory_request_bytes: number;
    }

    interface QualityGap {
      from: string;
      to: string;
      steps: number;
    }

    interface Quality {
      start: string;
      end: string;
      step_seconds: number;
      expected: number;
      present: number;
      nan: number;
      missing_ratio: number;
      gaps: QualityGap[];
      longest_gap_steps: number;
      jumps: number;
      duplicates: number;
      latest_sample: string;
      latest_lag_seconds: number;
    }

    interface History {
      metric: Metric;
      step_seconds: number;
      /** points are averaged into buckets of this many seconds when the window is long */
      bucket_seconds: number;
      unit: string;
      points: Array<{ time: string; value: number }>;
      quality: Quality;
      /** nothing has been collected for the metric yet */
      not_collected?: boolean;
    }

    type RecordKind =
      | 'scores'
      | 'backtests'
      | 'evaluations'
      | 'trainings'
      | 'executions'
      | 'admissions'
      | 'recommendation_evaluations';

    interface BatchResult {
      done: number;
      failed: Array<{ id: string; error: string }>;
    }

    interface Candle {
      time: string;
      open: number;
      high: number;
      low: number;
      close: number;
      mean: number;
      count: number;
    }

    /** a metric read from Prometheus for a window; `missing` only when Prometheus returned no sample in all of it */
    interface LiveSeries {
      metric: string;
      unit: string;
      step_seconds: number;
      bucket_seconds: number;
      candles: Candle[];
      quality: Quality;
      missing: boolean;
      query: string;
    }

    interface ComparePoint {
      time: string;
      value: number;
      predicted_at: string;
      replicas: number | null;
    }

    interface ConfigHistory {
      per: 'pod' | 'total';
      series?: LiveSeries;
      error?: string;
    }
    interface Compare {
      requests?: ConfigHistory;
      limits?: ConfigHistory;
      /** when the newest stored forecast of the metric was made, so a range without forecasts can say where they are */
      latest_forecast_at?: string;
      metric: string;
      unit: string;
      /** what the actual values are: one Pod, or all the replicas together */
      per?: 'pod' | 'total';
      actual: LiveSeries | null;
      actual_replicas: LiveSeries | null;
      algorithms: Array<{ algorithm_id: string; points: ComparePoint[] }>;
      replica_basis: string;
      bucket_seconds: number;
      from: string;
      to: string;
      actual_error?: string;
      /** why there is no actual replica curve: the module has no replica metric, or it could not be read */
      actual_replicas_error?: string;
      /** every enabled algorithm, with the reason for the ones that have no forecast in the window */
      statuses: AlgorithmStatus[];
      /** how long each read took in milliseconds (actual_ms, replicas_ms, predictions_ms): a slow chart says which read was slow */
      timings_ms?: Record<string, number>;
    }

    interface QueryTestRequest {
      datasource_id: number;
      query: string;
      level?: string;
      metric?: string;
      unit?: string;
      step_seconds?: number;
      module_id?: number;
      namespace?: string;
      workload?: string;
      service?: string;
      container?: string;
      from?: string;
      to?: string;
      scale?: number;
      precision?: number;
    }

    interface QueryTestResult {
      ok: boolean;
      /** template, datasource, syntax, query, empty or ok */
      stage: string;
      error?: string;
      rendered?: string;
      unit?: string;
      samples: number;
      min: number;
      max: number;
      mean: number;
      last: number;
      points: Array<{ time: string; value: number }>;
      from: string;
      to: string;
    }

    interface CollectResult {
      metric: Metric;
      from: string;
      to: string;
      fetched: number;
      stored: number;
      pruned: number;
      quality: Quality;
      error?: string;
    }

    interface PredictOutcome {
      metric: Metric;
      algorithm_id: string;
      status: 'ok' | 'skipped' | 'failed';
      reason?: string;
      points: number;
      model_version?: string;
      covariates?: string[];
      dropped_covariates?: Record<string, string>;
    }

    interface BacktestMetrics {
      points: number;
      cutoffs: number;
      mae: number;
      rmse: number;
      wape: number;
      pinball: number;
      peak_under: number;
      coverage: number;
      alpha: number;
      /** mean of prediction minus actual; absent in results stored before it existed */
      bias?: number;
      /** WAPE with an underestimate counting under_weight times; absent (under_weight 0) in older results */
      risk_wape?: number;
      under_weight?: number;
      skipped?: string;
    }

    interface BacktestRun {
      id: number;
      created_at: string;
      module_id: number;
      metric: Metric;
      algorithm_id: string;
      model_version: string;
      baseline_id: string;
      window_start: string;
      window_end: string;
      step_seconds: number;
      horizon_steps: number;
      cutoffs: number;
      metrics: string;
      baseline_metrics: string;
      promoted: boolean;
      reason: string;
    }

    type AlgorithmState = 'ready' | 'skipped' | 'failed' | 'not_run' | 'no_result' | 'inactive';

    /** the state of an enabled algorithm for a module metric, taken from the recorded runs */
    interface AlgorithmStatus {
      algorithm_id: string;
      status: AlgorithmState;
      reason: string;
      last_run_at?: string;
      /** set for an algorithm whose forecast is deliberately high ("P90", "peak envelope"): not the load that is expected */
      conservatism?: string;
    }

    interface LeaderboardEntry {
      /** when the newest evaluated forecast of the algorithm on the source was made, whatever the range */
      evaluated_at?: string;
      status: AlgorithmState;
      reason: string;
      metric: string;
      rank: number;
      algorithm_id: string;
      baseline: boolean;
      runs: number;
      points: number;
      wape: number;
      mae: number;
      bias: number;
      peak_under: number;
      risk_wape: number;
      coverage: number;
      beats_baseline?: boolean;
      promoted?: boolean;
    }

    interface Evaluation {
      id: number;
      created_at: string;
      module_id: number;
      metric: Metric;
      algorithm_id: string;
      prediction_time: string;
      points: number;
      mae: number;
      wape: number;
      bias: number;
      peak_under: number;
      coverage: number;
    }

    interface Recommendation {
      id: number;
      created_at: string;
      module_id: number;
      version: number;
      mode: Mode;
      valid_until: string;
      cpu_set: boolean;
      cpu_milli: number;
      cpu_source: string;
      memory_set: boolean;
      memory_bytes: number;
      memory_source: string;
      replicas_set: boolean;
      replicas: number;
      replicas_source: string;
      gpu_set: boolean;
      gpu: number;
      gpu_source: string;
      /** the algorithm instance whose forecast decided the recommendation, and its score */
      algorithm: string;
      score: number;
      effective_max_replicas: number;
      detail: string;
      degraded: boolean;
      /** JSON object: field -> reason code */
      degrade_reasons: string;
      oom_floor: boolean;
      /** the version of the Pod resource spec the snapshot carries: it changes only when the spec does */
      resource_version: number;
      resource_changed_at: string | null;
      /** the snapshot kept the spec in force although the forecast computed another value */
      resource_held: boolean;
      /** kept as history (the first, every change, one an hour at least) and why */
      snapshot: boolean;
      snapshot_reason: string;
      /** what decided the module when it was made: algorithm, recommend, strategy:<name> or none ('' for records made before it was kept) */
      decision_mode: string;
      /** the figures are shown and nobody acts on them (a calculation of the recommendation mode that is not certain), and why */
      advisory: boolean;
      advisory_reason: string;
      /** the node pool recommended for the Pod (0 and empty = none) */
      node_pool_id: number;
      node_pool: string;
      /** the version as it is read: the day it was made and which of that day it is */
      version_label: string;
      /** why a recommendation that is shown only is: pending, uncertain, no_data, stale or unreadable ('' for others) */
      advisory_kind?: string;
    }

    type SnapshotState = 'pending' | 'applied' | 'failed' | 'expired' | 'advisory';

    interface SnapshotOutcome {
      Applied: number;
      Observed: number;
      Held: number;
      Conflict: number;
      Error: number;
      Admitted: number;
      LastAt: string | null;
      LastError: string;
    }

    /** a snapshot of the recommendation history with what became of it */
    interface Snapshot extends Recommendation {
      state: SnapshotState;
      state_reason: string;
      current: boolean;
      outcome: SnapshotOutcome;
      /** the version of the next snapshot (0 while this one is current) */
      span_end: number;
      next_label?: string;
      executions?: Execution[];
    }

    type DegradeReason =
      | 'no_data'
      | 'stale_data'
      | 'insufficient_history'
      | 'predictor_failed'
      | 'no_prediction'
      | 'stale_prediction'
      | 'no_eligible_model'
      | 'no_forecast_metric'
      | 'recovering'
      | 'held_last'
      | 'low_score'
      | 'short_history'
      | 'predict_timeout'
      | 'oom_floor'
      | 'rule_unavailable'
      | 'rule_uncertain'
      | 'rule_no_data';

    type FallbackKind = 'degrade' | 'rollback';

    interface ConfigPoint {
      set: boolean;
      value: number;
      source?: string;
    }

    /** what happened to one field: why, from which configuration to which */
    interface FallbackChange {
      field: 'cpu' | 'memory' | 'replicas' | 'gpu' | 'memory_floor';
      trigger: string;
      note?: string;
      original: ConfigPoint;
      target: ConfigPoint;
      /** the cause of the newest recommendation of the episode, when it is another than the one it began with */
      now_trigger?: string;
      now_note?: string;
    }

    /** a degradation episode (a safe preset ran because the forecast, data or decision was not usable) or a rollback (a decided change was not applied) */
    interface FallbackRecord {
      /** what decided the recommendation the record is about ('' when none that is kept) */
      decision_mode?: string;
      id: string;
      kind: FallbackKind;
      at: string;
      module_id: number;
      changes: FallbackChange[];
      result_state: string;
      result: string;
      snapshot_id?: number;
      version?: number;
      version_label?: string;
      execution_id?: number;
      recovered_at: string | null;
      duration_seconds: number;
      ongoing: boolean;
      reasons: Record<string, string>;
      notes: Record<string, string>;
    }

    interface Execution {
      /** what decided the recommendation the record acted on ('' when none that is kept) */
      decision_mode?: string;
      id: number;
      created_at: string;
      module_id: number;
      namespace: string;
      scaler: string;
      target_kind: string;
      target_name: string;
      current: number;
      ready: number;
      desired: number;
      action: string;
      result: string;
      reason: string;
      /** the recommendation version the operator acted on */
      decision_version: number;
      decision_label?: string;
      /** who changed the replicas: the platform's operator, or a HorizontalPodAutoscaler of the cluster */
      source: 'operator' | 'hpa';
      /** of a record of a HorizontalPodAutoscaler: its name, bounds, the replicas it saw and what it measured against its targets */
      hpa_name?: string;
      hpa_min?: number;
      hpa_max?: number;
      hpa_replicas?: number;
      hpa_metrics?: string;
      /** the operator's id of the action, unique: a report sent twice is stored once; empty for rows from before it existed */
      record_id?: string | null;
      /** when the platform heard of the action: later than created_at (when the operator acted) after an outage */
      reported_at?: string | null;
      /** what the replicas followed: decision, cache, fallback or frozen */
      decision_source?: string;
      /** the state of the module in an outage of the platform: normal, cached, holding, degraded or recovering */
      degrade_state?: string;
      operator?: string;
    }

    interface Paged<T> {
      list: T[];
      total: number;
      /** how many days a text search with no time range read back (the platform set it); absent or 0 when the request had its own range */
      search_window_days?: number;
    }

    interface SourceUsage {
      source: string;
      backtest?: { at: string; wape: number; peak_under: number; points: number; promoted: boolean; reason: string };
      measured?: { runs: number; wape: number; peak_under: number; points: number };
    }

    /** how one algorithm performs for one module: its accuracy on each of the module's forecast sources */
    interface UsageModule {
      module_id: number;
      module_name: string;
      namespace: string;
      workload: string;
      enabled: boolean;
      score: number | null;
      rank: number;
      source_usage: SourceUsage[];
      mode: Mode;
      /** the metrics of the dataset the algorithm runs on for this module */
      dataset: Array<{
        key: string;
        name: string;
        kind: string;
        category: string;
        unit: string;
        step_seconds: number;
        mapping: string;
        query: string;
        enabled: boolean;
      }>;
    }

    interface AlgorithmUsage {
      algorithm: AlgorithmDefinition;
      enabled: boolean;
      modules: UsageModule[];
    }

    /** one algorithm on one module, followed from the scheduled task down to the evaluation of its predictions */
    interface Trace {
      module: { id: number; name: string; enabled: boolean; mode: Mode };
      algorithm: string;
      algorithm_enabled: boolean;
      source: string;
      task: { task_type: string; defined: boolean; cron_expr?: string; enabled?: boolean };
      prediction: {
        present: boolean;
        prediction_time?: string;
        model_version?: string;
        points?: number;
        first_target?: string;
        last_target?: string;
        unit?: string;
        current_version?: string;
        version_current?: boolean;
      };
      evaluation?: Evaluation;
      backtest?: { id: number; at: string; promoted: boolean; reason: string; params_current: boolean };
      score?: { score: number; rank: number; at: string; windows: number; selected: boolean };
    }

    /** the figures behind a score, see scoring.Result; accuracies are 0..1 and negative when there was no data */
    /** a value per resource: cores, bytes, cards; a resource with no data in the window is absent */
    interface ScoreFigures {
      replicas: number;
      cpu?: number | null;
      memory?: number | null;
      gpu?: number | null;
    }

    /** one evaluated window as it entered the grade: the forecast, the actual need and the error of each resource */
    interface ScoreWindowDetail {
      start: string;
      end: string;
      predicted: ScoreFigures;
      actual: ScoreFigures;
      error: ScoreFigures;
      under_provisioned: boolean;
      oom: number;
      complete: boolean;
      /** picked because the load rose in it (rise: 0.3 = its peak is 30% above the window before), not because it is one of the newest */
      event?: boolean;
      rise?: number;
    }

    /** the newest grade of one algorithm of one module on one resource (or the combination) */
    interface ScoreRow {
      key: string;
      score_id: number;
      module_id: number;
      module_name: string;
      algorithm: string;
      algorithm_id: string;
      metric: 'cpu' | 'memory' | 'gpu' | 'overall';
      score: number;
      accuracy: number;
      rank: number;
      ranked: number;
      windows: number;
      at: string;
      selected: boolean;
      result?: ScoreDetail;
      breakdown?: BreakdownRow[];
    }

    interface ScoreDetail {
      details?: ScoreWindowDetail[];
      sources?: Record<string, string[]>;
      under_weight?: number;
      score: number;
      windows: number;
      replica_accuracy: number;
      cpu_accuracy: number;
      memory_accuracy: number;
      gpu_accuracy: number;
      replica_exact: number;
      under_provisioned: number;
      oom_events: number;
      oom_penalty: number;
      completeness: number;
    }

    /** one part of a score: accuracy and error on a resource, the weight it had and what it contributed */
    interface BreakdownRow {
      metric: 'replicas' | 'cpu' | 'memory' | 'gpu';
      accuracy: number;
      error: number;
      weight: number;
      contribution: number;
      /** the grade of this resource by itself (0-100): what ranks the algorithms for CPU, for memory and for GPU */
      score?: number;
    }

    /** how one algorithm forecast one source of a module against the actuals */
    interface MetricScore {
      algorithm_id: string;
      metric: string;
      source_name: string;
      kind: string;
      category: MetricCategory;
      unit: string;
      source_weight: number;
      weight: number;
      runs: number;
      points: number;
      mae: number;
      rmse: number;
      error: number;
      accuracy: number;
      bias: number;
      peak_under: number;
      coverage: number;
      in_composite: boolean;
    }

    interface AlgorithmCompositeScore {
      algorithm_id: string;
      baseline: boolean;
      custom: boolean;
      accuracy: number;
      error: number;
      score: number;
      rank: number;
      sources: number;
      runs: number;
      points: number;
      best: boolean;
      beats_baseline?: boolean;
    }

    interface MetricScores {
      module_id: number;
      algorithms: AlgorithmCompositeScore[];
      metrics: MetricScore[];
      best: string;
      comparable: boolean;
      sources: string[];
      /** enabled algorithms with nothing measured in the range, with the reason */
      unranked: AlgorithmStatus[];
    }

    interface CurrentRankingRow {
      algorithm: string;
      score: number;
      rank: number;
      windows: number;
      selected: boolean;
      at: string;
      result?: ScoreDetail;
      breakdown: BreakdownRow[];
      weight: number;
    }

    interface CurrentRanking {
      module_id: number;
      module_name: string;
      namespace: string;
      workload: string;
      best: string;
      selected: string;
      rows: CurrentRankingRow[];
    }

    interface HistoryRankingRow {
      algorithm: string;
      score: number;
      rank: number;
      windows: number;
      selected: boolean;
      breakdown: BreakdownRow[];
    }

    interface HistoryRanking {
      module_id: number;
      module_name: string;
      at: string;
      window_start: string;
      window_end: string;
      best: string;
      selected: string;
      rows: HistoryRankingRow[];
    }

    interface AlgorithmScore {
      id: number;
      created_at: string;
      module_id: number;
      module_name?: string;
      result?: ScoreDetail;
      breakdown?: BreakdownRow[];
      algorithm: string;
      algorithm_id: string;
      score: number;
      rank: number;
      windows: number;
      detail: string;
      window_start: string;
      window_end: string;
      selected: boolean;
    }

    interface RankingRow {
      name: string;
      algorithm_id: string;
      enabled: boolean;
      weight: number;
      score: number | null;
      rank: number;
      windows: number;
      selected: boolean;
      at: string | null;
      detail?: ScoreDetail;
      breakdown?: BreakdownRow[];
      /** rank and score at the evaluation before the latest one; null when it was evaluated once */
      previous_rank: number | null;
      previous_score: number | null;
      /** ready for a scored algorithm; otherwise why an enabled one has no score */
      status: AlgorithmState;
      reason: string;
    }

    interface Ranking {
      list: RankingRow[];
      selected: string;
      challenger: string;
      challenger_cycles: number;
    }

    interface Admission {
      /** what decided the recommendation the record answered with ('' when none that is kept) */
      decision_mode?: string;
      id: number;
      created_at: string;
      module_id: number;
      namespace: string;
      workload: string;
      container: string;
      applied: boolean;
      reason: string;
      version: number;
      version_label?: string;
      cpu_milli: number;
      memory_bytes: number;
      gpu: number;
      original_cpu_milli: number;
      original_memory_bytes: number;
      limit_cpu_milli: number;
      limit_memory_bytes: number;
      workload_kind: string;
      mode: string;
      algorithm: string;
      /** rollout, scale, deploy, or empty when the caller did not say */
      origin?: string;
      revision?: string;
      /** the uid of the admission request (Kyverno's request.uid): what ties the record to a real admission event */
      request_uid?: string | null;
      operation?: string;
    }

    /** one source's line of the multi-metric calculation, see multimetric.Row */
    interface CalcRow {
      key: string;
      name: string;
      kind: string;
      resource: SourceResource;
      stat: SourceStat;
      priority: number;
      weight: number;
      demand: number;
      threshold?: number;
      ratio?: number;
      share: number;
      used: boolean;
      triggered?: boolean;
      note?: string;
    }

    interface CalcResult {
      rows: CalcRow[];
      resources: Record<string, { value: number; combine: CombineMode; sources: string[] }>;
      pressure: number;
      max_ratio: number;
      triggered: boolean;
      notes?: string[];
    }

    interface SelectionRow {
      algorithm: string;
      catalog: string;
      score: number;
      scored: boolean;
      weight: number;
      value: number;
      rank: number;
      eligible: boolean;
      reason: string;
      chosen: boolean;
      /** the newest forecasts of the algorithm compared with the load that came: steps compared, how far off (WAPE), direction (bias, positive = above) */
      tracked?: boolean;
      tracking_points?: number;
      tracking_wape?: number;
      tracking_bias?: number;
      /** its forecasts of the last steps missed by far, so it was taken out of the running */
      lagging?: boolean;
    }

    /** the replicas one algorithm asks for in a look-ahead window, and how far it is trusted */
    interface AheadVote {
      algorithm: string;
      replicas: number;
      credibility: number;
    }

    interface AheadConsensus {
      replicas: number;
      quantile: number;
      min: number;
      max: number;
      leader: string;
      votes: AheadVote[];
      reason: string;
    }

    interface AheadWindow {
      seconds: number;
      steps: number;
      lead?: boolean;
      horizon?: boolean;
      needs: Array<{ algorithm: string; replicas: number }>;
      consensus: number;
    }

    /** how far ahead of the load the capacity is asked for, and what that is made of */
    interface AheadLead {
      seconds: number;
      ready_seconds: number;
      ready_source: 'measured' | 'configured';
      /** the level (0..1) the ready times and the lateness margin were taken at */
      percentile?: number;
      ready_samples: number;
      node_seconds: number;
      decision_seconds: number;
      margin_seconds: number;
      capped: boolean;
      reason: string;
    }

    /** the forward-looking part of the replica decision */
    /** how far ahead the forecasts reach, and whether the configured forecast period was too short for the lead */
    interface AheadReach {
      configured_minutes: number;
      effective_minutes: number;
      extended: boolean;
      reason: string;
    }

    interface Ahead {
      reach?: AheadReach;
      lead: AheadLead;
      windows: AheadWindow[];
      up: AheadConsensus;
      down: AheadConsensus;
      live: { ok: boolean; need: number; resource?: string; value?: number; at?: string; note?: string };
      settlement: { replicas: number; action: 'up' | 'down' | 'hold'; emergency: boolean; reason: string };
      current: number;
      outcomes: { judged: number; timely: number; late: number; unneeded: number; open: number };
      notes?: string[];
      leader?: string;
    }

    /** a scale-up decided ahead of the load, and later whether the replicas were Ready before the load needed them */
    interface ScaleOutcome {
      id: number;
      created_at: string;
      module_id: number;
      version: number;
      decided_at: string;
      from_replicas: number;
      to_replicas: number;
      emergency: boolean;
      lead_seconds: number;
      lead_source: string;
      algorithm: string;
      votes: string;
      verdict: 'pending' | 'timely' | 'late' | 'unneeded';
      final: boolean;
      actual_need: number;
      needed_at: string | null;
      ready_at: string | null;
      ready_seconds: number;
      late_seconds: number;
      slack_seconds: number;
      note: string;
    }

    interface Expansion {
      mode: MaxReplicasMode;
      base: number;
      hard: number;
      wanted: number;
      effective: number;
      expanded: boolean;
      reason: string;
    }

    /** one entry of the forecast metric catalog, see forecastsvc.MetricDef */
    interface MetricDef {
      name: string;
      group: 'usage' | 'prediction' | 'performance' | 'execution';
      help: { zh: string; en: string };
      value: { zh: string; en: string };
      unit: string;
      labels: string[];
      table: string;
      time: string;
      agg: 'avg' | 'max' | 'last';
      retention_days: number;
      export?: { name: string; fixed?: Record<string, string> };
    }

    interface MetricSeries {
      labels: Record<string, string>;
      points: Array<{ ts: number; value: number }>;
    }

    interface MetricQueryResult {
      name: string;
      group: string;
      unit: string;
      agg: string;
      from: number;
      to: number;
      step_seconds: number;
      truncated: boolean;
      series: MetricSeries[];
    }

    interface MetricQueryParams {
      name: string;
      module_id: number;
      metric?: string;
      algorithm?: string;
      from?: string;
      to?: string;
      step?: number;
      max_points?: number;
    }
    /** a price rule of the cost: what an hour of the nodes it matches costs (an estimate typed in, never read from a bill) */
    interface CostPriceRule {
      id: number;
      name: string;
      match_kind: 'all' | 'label' | 'name';
      label_key: string;
      label_value: string;
      name_pattern: string;
      hourly_price: number;
      currency: string;
      priority: number;
      enabled: boolean;
      remark: string;
    }

    type CostPriceRulePayload = Partial<Omit<CostPriceRule, 'id'>> & { name: string };

    interface CostNode {
      node: string;
      priced: boolean;
      rule?: string;
      currency?: string;
      hourly: number;
      allocated: number;
      idle: number;
      pods: number;
      note?: string;
    }

    interface CostWorkload {
      namespace: string;
      kind: string;
      workload: string;
      pods: number;
      cpu_milli: number;
      memory_bytes: number;
      hourly: number;
    }

    /** the cost in one currency: amounts of two currencies are never added */
    interface CostCurrency {
      currency: string;
      hourly: number;
      allocated: number;
      idle: number;
      idle_share: number;
      monthly: number;
      cpu_core_hour: number;
      memory_gib_hour: number;
      nodes: CostNode[];
      workloads: CostWorkload[];
    }

    /** what the cluster costs now, read from kube-state-metrics */
    interface CostOverview {
      datasource: { id: number; name: string };
      at: string;
      nodes: number;
      pods: number;
      notes: string[];
      cpu_share_percent: number;
      hours_per_month: number;
      rules: number;
      allocation: { currencies: CostCurrency[]; unpriced: CostNode[]; notes?: string[] };
    }

    interface CostUsage {
      points: number;
      p50: number;
      p95: number;
      p99: number;
      max: number;
    }

    interface CostCandidate {
      level: 'aggressive' | 'balanced' | 'conservative';
      value: number;
      saving: number;
      monthly_saving: number;
    }

    /** one resource of one workload; CPU in cores, memory in bytes, per Pod */
    interface CostResource {
      resource: 'cpu' | 'memory';
      request: number;
      safe: number;
      usage: CostUsage;
      utilization: number;
      idle: boolean;
      surplus: number;
      enough: boolean;
      note?: string;
      candidates: CostCandidate[];
      candidate_note?: string;
      surplus_monthly: number;
    }

    interface CostModule {
      module_id: number;
      name: string;
      namespace: string;
      workload_kind: string;
      workload: string;
      replicas: number;
      external: boolean;
      cpu: CostResource | null;
      memory: CostResource | null;
    }

    interface CostModules {
      window_days: number;
      currency: string;
      money_note?: string;
      cpu_core_hour: number;
      memory_gib_hour: number;
      idle_percent: number;
      margin_percent: number;
      modules: CostModule[];
    }

    interface CostSimResult {
      nodes_before: number;
      nodes_after: number;
      pods_changed: number;
      released: string[];
      blocked: { node: string; reason: string; pod?: string }[];
      savings: { currency: string; nodes: number; hourly: number; monthly: number }[];
      unpriced_released: number;
      unmodeled: string[];
    }

    interface CostSimulation {
      datasource: { id: number; name: string };
      at: string;
      level: string;
      window_days: number;
      notes: string[];
      changes: {
        module_id: number;
        name: string;
        namespace: string;
        kind: string;
        workload: string;
        cpu_milli: number;
        memory_bytes: number;
      }[];
      now: CostSimResult;
      with: CostSimResult;
    }
  }

  namespace Ldap {
    interface Settings {
      enabled: boolean;
      url: string;
      start_tls: boolean;
      skip_verify: boolean;
      has_ca_cert: boolean;
      bind_dn: string;
      has_bind_password: boolean;
      user_base_dn: string;
      user_filter: string;
      display_name_attr: string;
      email_attr: string;
      phone_attr: string;
      group_base_dn: string;
      group_filter: string;
      group_name_attr: string;
      timeout_seconds: number;
      default_role_code: string;
      /** one "directory group=role code" per line */
      group_role_mappings: string;
    }

    interface SettingsPayload extends Omit<Settings, 'has_ca_cert' | 'has_bind_password'> {
      ca_cert?: string;
      clear_ca_cert?: boolean;
      bind_password?: string;
    }

    interface TestResult {
      ok: boolean;
      error?: string;
      user?: { dn: string; display_name: string; email: string; groups: string[]; disabled: boolean; roles: string[] };
    }

    interface SyncResult {
      checked: number;
      disabled: number;
      enabled: number;
      refreshed: number;
    }
  }
}
