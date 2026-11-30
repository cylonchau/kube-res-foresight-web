declare namespace Api {
  /** What the recommendation mode keeps of its own: the results of its cycles, their records and the actual evaluations. */
  namespace RecommendationMode {
    type Caliber = 'P90' | 'P95' | 'P99' | 'MAX';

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
      resource_class: '' | 'cpu' | 'memory';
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
      caliber: Caliber;
      latest: Result | null;
      computed: number;
      uncertain: number;
      failed: number;
      actual: Score | null;
      best: Score | null;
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

    interface Run {
      id: number;
      started_at: string;
      module_id: number;
      module: string;
      duration_ms: number;
      status: RunStatus;
      caliber: Caliber;
      period: string;
      message: string;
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
      module_id?: number;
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
