declare namespace Api {
  /** the node pools a workload can be steered to: see model.NodePool */
  namespace NodePool {
    /** the resource classes: a module is recommended a pool of the type of its class */
    type Kind = Api.Forecast.ResourceClassName;

    interface Pool {
      id: number;
      created_at: string;
      updated_at: string;
      name: string;
      kind: Kind | string;
      /** the labels put on a Pod that goes to the pool (the Node Selector of the Pod spec) */
      node_selector: Record<string, string>;
      /** the labels the nodes of the pool carry; empty finds them by the Node Selector */
      node_labels: Record<string, string> | null;
      enabled: boolean;
    }

    interface PoolList {
      list: Pool[];
      total: number;
      page: number;
      pageSize: number;
    }

    interface SearchParams {
      page: number;
      page_size: number;
      keyword?: string;
      kind?: Kind;
      enabled?: boolean;
    }

    /** a module with its resource class and the node pool recommended for it, worked out now */
    interface ModulePool {
      module_id: number;
      name: string;
      cluster: string;
      namespace: string;
      workload: string;
      enabled: boolean;
      run_mode: Api.Forecast.Mode;
      decision_mode: string;
      /** node pool recommendation is on: only then is the pool part of the recommendation */
      pool_enabled: boolean;
      class: Api.Forecast.ModuleClass;
      choice: Api.Forecast.NodePoolChoice | null;
    }

    interface ModulePoolList {
      list: ModulePool[];
      total: number;
    }

    type Payload = Partial<Omit<Pool, 'id' | 'created_at' | 'updated_at'>>;
  }
}
