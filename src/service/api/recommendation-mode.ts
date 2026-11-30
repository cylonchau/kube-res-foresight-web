import { request } from '../request';

const base = '/api/v1/recommendation-mode';

/** every module of the recommendation mode with how its newest calculation went */
export function fetchGetRecommendationModules(params: Api.RecommendationMode.Query) {
  return request<Api.RecommendationMode.ModulePage>({ url: `${base}/modules`, method: 'get', params });
}

/** how the cycles of the background calculation went */
export function fetchGetRecommendationRuns(params: Api.RecommendationMode.Query) {
  return request<Api.RecommendationMode.RunPage>({ url: `${base}/runs`, method: 'get', params });
}
