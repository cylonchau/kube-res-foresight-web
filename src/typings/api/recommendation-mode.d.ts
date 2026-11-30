declare namespace Api {
  /** What the recommendation mode keeps of its own: the results of its cycles and their records. */
  namespace RecommendationMode {
    type Caliber = 'P90' | 'P95' | 'P99' | 'MAX';

    /** the result of one cycle at the basis the module had chosen */
    interface Result {
      id: number;
      computed_at: string;
      caliber: Caliber;
      period: string;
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
      certain: boolean;
      caution: string;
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
    }

    interface ModulePage {
      list: Module[];
      total: number;
      counts: Record<ModuleState, number>;
      /** how many modules follow the recommendation mode, whatever the filters keep */
      modules: number;
    }

    interface RunPage {
      list: Run[];
      total: number;
      total_capped?: boolean;
      counts: Record<RunStatus, number>;
    }

    interface Query {
      keyword?: string;
      state?: string;
      module_id?: number;
      status?: string;
      from?: string;
      to?: string;
      page?: number;
      page_size?: number;
    }
  }
}
