declare namespace Api {
  /** the node pools a workload can be steered to: see model.NodePool */
  namespace NodePool {
    /** CPU-intensive or memory-intensive; a pool made by an earlier release may still say another, until a type is chosen for it */
    type Kind = 'cpu' | 'memory';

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

    type Payload = Partial<Omit<Pool, 'id' | 'created_at' | 'updated_at'>>;
  }
}
