import { request } from '../request';

const base = '/api/v1/recommendation-mode';

/** the results of one module over a stretch of time, a line per basis */
export function fetchGetRecommendationHistory(params: Api.RecommendationMode.Query) {
  return request<Api.RecommendationMode.History>({ url: `${base}/history`, method: 'get', params });
}

/** module by module: what is recommended now, how the cycles went and how the results held against the use that followed */
export function fetchGetRecommendationEffect(params: Api.RecommendationMode.Query) {
  return request<Api.RecommendationMode.Page<Api.RecommendationMode.Effect>>({
    url: `${base}/effect`,
    method: 'get',
    params
  });
}

/** the results held against the use that followed them */
export function fetchGetRecommendationEvaluations(params: Api.RecommendationMode.Query) {
  return request<Api.RecommendationMode.Page<Api.RecommendationMode.Evaluation>>({
    url: `${base}/evaluations`,
    method: 'get',
    params
  });
}

/** makes the actual evaluations that are due now, of one module or of every module of the mode */
export function fetchRunRecommendationEvaluation(moduleId?: number) {
  return request<{ done: number; failed?: string }>({
    url: `${base}/evaluate`,
    method: 'post',
    params: moduleId ? { module_id: moduleId } : undefined,
    // it reads Prometheus for every stretch that has no record yet
    timeout: 180000
  });
}

/** the bases ranked by the actual evaluations */
export function fetchGetRecommendationLeaderboard(params: Api.RecommendationMode.Query) {
  return request<{ list: Api.RecommendationMode.Score[]; total: number }>({
    url: `${base}/leaderboard`,
    method: 'get',
    params
  });
}

/** every module of the recommendation mode with how its newest calculation went */
export function fetchGetRecommendationModules(params: Api.RecommendationMode.Query) {
  return request<Api.RecommendationMode.ModulePage>({ url: `${base}/modules`, method: 'get', params });
}

/** how the cycles of the background calculation went */
export function fetchGetRecommendationRuns(params: Api.RecommendationMode.Query) {
  return request<Api.RecommendationMode.RunPage>({ url: `${base}/runs`, method: 'get', params });
}
