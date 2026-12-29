declare namespace Api {
  namespace Forecast {
    /** one figure of the newest recommendation: what it is, where it came from, and the code of the degradation when it fell back */
    interface ReportField {
      field: 'replicas' | 'cpu' | 'memory' | 'gpu';
      set: boolean;
      value: number;
      source: string;
      reason?: string;
      code?: string;
      note?: string;
    }

    interface ReportForecast {
      algorithm: string;
      score: number;
      predict_mode: string;
      replica_mode: string;
      headroom: number;
      reserve: number;
      pod_rps: number;
      /** the peaks of the forecast of the algorithm that decided, 0 when it gave none */
      cpu_peak: number;
      memory_peak: number;
      rps_peak: number;
      parts?: Api.Forecast.NeedParts;
      plan?: {
        algorithm: string;
        replicas: number;
        needed: number;
        binding: string;
        constraints: Array<{
          name: string;
          needed: number;
          peak_demand: number;
          unit_capacity: number;
          formula?: string;
        }>;
        reason: string;
      };
    }

    /** the calculation of the recommendation mode a decision was made of */
    interface ReportRule {
      period: string;
      caliber: '' | 'P90' | 'P95' | 'P99';
      checked_at: string;
      certain: boolean;
      caution: string;
      replicas_set: boolean;
      current_replicas: number;
      recommended_replicas: number;
      replicas_formula: string;
      cpu_set: boolean;
      cpu_current_milli: number;
      cpu_recommended_milli: number;
      memory_set: boolean;
      memory_current_bytes: number;
      memory_recommended_bytes: number;
      cpu_p90: number;
      cpu_p95: number;
      cpu_p99: number;
      memory_p90: number;
      memory_p95: number;
      memory_p99: number;
      formula: string;
    }

    interface ReportPeriod {
      name: string;
      enabled: boolean;
      active: boolean;
      replicas: number;
      replica_mode?: string;
      cpu_milli: number;
      memory_bytes: number;
    }

    interface ReportTrigger {
      name: string;
      enabled: boolean;
      active: boolean;
      fired: boolean;
      metric: string;
      stat: string;
      window_minutes: number;
      operator: string;
      threshold: number;
      value: number;
      samples: number;
      reason: string;
    }

    interface ReportBasis {
      kind: 'forecast' | 'rule' | 'periods' | 'triggers' | 'fixed' | 'none';
      forecast?: ReportForecast;
      rule?: ReportRule;
      rule_why?: string;
      periods?: ReportPeriod[];
      triggers?: ReportTrigger[];
      trigger_outcome?: { base: number; current: number; result: number; rule: string };
      fixed?: number;
    }

    /** the running state of a module, what it rests on and what decides its replicas: see forecastsvc.ModuleReport */
    interface ModuleReport {
      snapshot_need?: NeedDetail;
      replica_guard?: Api.Rule.ReplicaGuard;
      module_id: number;
      name: string;
      at: string;
      state: ModuleState;
      enabled: boolean;
      run_mode: Mode;
      decision_mode: string;
      /** the newest recommendation was made with another way of deciding than the module has now */
      outdated: boolean;
      /** when the operator of the module's cluster was last heard from, and that it has been away too long (a module in auto mode) */
      operator_seen_at?: string;
      operator_offline?: boolean;
      recommendation?: {
        version: number;
        version_label?: string;
        advisory_kind?: string;
        computed_at: string;
        valid_until: string;
        ttl_seconds: number;
        decision_mode: string;
        advisory: boolean;
        advisory_reason?: string;
      };
      fields: ReportField[];
      degradation?: { since?: string; healthy_cycles: number; need_cycles: number };
      run: { failures: number; last_error?: string; last_run_at?: string; last_success_at?: string };
      replicas: ReportField & {
        applies: boolean;
        needed: number;
        current?: number;
        ready?: number;
        current_from?: 'execution' | 'inventory';
        current_at?: string;
        min: number;
        max: number;
      };
      basis: ReportBasis;
      oom?: { active: boolean; events: number; floor_bytes?: number; reason: string };
      operator?: Api.Forecast.Execution;
      pace: {
        step_up: number;
        step_down: number;
        cooldown_up_seconds: number;
        cooldown_down_seconds: number;
      };
      class: ModuleClass;
      rule_max_age_minutes: number;
      min_score: number;
      min_seasons: number;
    }
  }
}
