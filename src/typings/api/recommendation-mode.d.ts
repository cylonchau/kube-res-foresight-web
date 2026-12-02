declare namespace Api {
  /** What the recommendation mode keeps of its own: the results of its cycles, their records and the actual evaluations. */
  namespace RecommendationMode {
    type Caliber = 'P90' | 'P95' | 'P99' | 'MAX';

    /** one result of a cycle at one basis */
    interface Result {
      id: number;
      computed_at: string;
      module_id: number;
      caliber: Caliber;
      adopted: boolean;
      period: string;
      window_from: string;
      window_to: string;
      cpu_set: boolean;
      cpu_current_milli: number;
      cpu_milli: number;
      cpu_limit_milli: number;
      memory_set: boolean;
      memory_current_bytes: number;
      memory_bytes: number;
      memory_limit_bytes: number;
      replicas_set: boolean;
      current_replicas: number;
      replicas: number;
      resource_class: '' | Api.Forecast.ResourceClassName;
      certain: boolean;
      caution: string;
    }

    interface HistoryPoint {
      /** unix seconds */
      at: number;
      cpu_milli: number | null;
      memory_bytes: number | null;
      replicas: number | null;
      certain: boolean;
      adopted: boolean;
    }

    interface History {
      module_id: number;
      from: string;
      to: string;
      series: Record<Caliber, HistoryPoint[]>;
      current: HistoryPoint[];
      /** when the newest stored result of the module was calculated */
      latest_at?: string;
    }

    interface Score {
      module_id: number;
      caliber: Caliber;
      evaluations: number;
      covered: number;
      cpu_checked: number;
      cpu_covered: number;
      cpu_spare: number;
      memory_checked: number;
      memory_covered: number;
      memory_spare: number;
      rank: number;
      cover_rate: number;
    }

    interface Effect {
      module_id: number;
      name: string;
      namespace: string;
      workload: string;
      mode: string;
      enabled: boolean;
      /** in the recommendation mode now; one that left it is listed for what it made while it was */
      following: boolean;
      caliber: Caliber;
      latest: Result | null;
      computed: number;
      uncertain: number;
      failed: number;
      actual: Score | null;
      best: Score | null;
      /** what the newest cycle gave at every basis, and how each basis did over the period, best first */
      results?: Result[];
      calibers?: Score[];
    }

    interface Evaluation {
      id: number;
      evaluated_at: string;
      module_id: number;
      module: string;
      computed_at: string;
      caliber: Caliber;
      adopted: boolean;
      from: string;
      to: string;
      cpu_milli: number;
      memory_bytes: number;
      memory_limit_bytes: number;
      replicas: number;
      cpu_p90: number;
      cpu_p95: number;
      cpu_p99: number;
      cpu_max: number;
      memory_p90: number;
      memory_p95: number;
      memory_p99: number;
      memory_max: number;
      /** the JVM heap one Pod used (bytes), when the module measured it */
      jvm_measured: boolean;
      jvm_heap_p90: number;
      jvm_heap_p95: number;
      jvm_heap_p99: number;
      jvm_heap_max: number;
      /** the GPUs one Pod used (cards), when the module measured them */
      gpu_measured: boolean;
      gpu_p90: number;
      gpu_p95: number;
      gpu_p99: number;
      gpu_max: number;
      actual_replicas: number;
      cpu_total_p99: number;
      cpu_checked: boolean;
      cpu_covered: boolean;
      cpu_used: number;
      cpu_spare: number;
      memory_checked: boolean;
      memory_covered: boolean;
      memory_used: number;
      memory_spare: number;
      covered: boolean;
    }

    type RunStatus = 'computed' | 'uncertain' | 'failed';
    /** how the newest cycle went, or why there is none */
    type ModuleState = RunStatus | 'waiting' | 'disabled';

    interface Run {
      id: number;
      started_at: string;
      module_id: number;
      module?: string;
      duration_ms: number;
      status: RunStatus;
      caliber: Caliber | '';
      period: string;
      message: string;
    }

    interface Module {
      module_id: number;
      name: string;
      cluster: string;
      namespace: string;
      workload: string;
      workload_kind: string;
      enabled: boolean;
      mode: string;
      caliber: Caliber;
      period: string;
      state: ModuleState;
      run?: Run;
      result?: Result;
      /** what the newest cycle gave at every basis */
      results?: Result[];
    }

    interface ModulePage {
      list: Module[];
      total: number;
      counts: Record<ModuleState, number>;
      /** how many modules follow the recommendation mode, whatever the filters keep */
      modules: number;
    }

    interface Page<T> {
      list: T[];
      total: number;
      total_capped?: boolean;
    }

    interface RunPage extends Page<Run> {
      counts: Record<RunStatus, number>;
    }

    interface Query {
      keyword?: string;
      state?: string;
      module_id?: number;
      /** only the modules of this cluster */
      cluster?: string;
      caliber?: string;
      covered?: string;
      adopted?: boolean;
      status?: string;
      from?: string;
      to?: string;
      page?: number;
      page_size?: number;
    }
  }
}
