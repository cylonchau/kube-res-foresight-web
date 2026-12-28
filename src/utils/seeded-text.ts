/**
 * Words the platform wrote into its database when it was set up (the scheduled tasks and the built-in roles), said in the language of the
 * page. A text somebody changed no longer equals the seeded one and is shown as it is. A Go test (pkg/migration) fails when a task or a
 * role is seeded with words that are not here.
 */
import { getLocale } from '@/locales';

const chinese = () => getLocale() === 'zh-CN';

/** the description of each scheduled task, as seeded (and as an earlier version seeded it), in Chinese */
export const TASK_TEXTS: Record<string, string> = {
  // the periodic AI task of the resource dashboard (assistant.AdviceTaskName)
  'Resource advice': '资源建议',
  'Queue the AI scheduled tasks that are due (the tasks are made in the chat or in AI configuration)':
    '把到期的 AI 定时任务排入队列（任务在聊天或 AI 配置里创建）',
  'Collect history, predict and recommend for every enabled module': '为每个已启用的模块采集历史、预测并生成推荐',
  'Disable accounts the LDAP directory disabled or removed': '禁用 LDAP 目录里已禁用或删除的账号',
  'Score and rank the algorithm instances of every module': '为每个模块的算法评分并排名',
  'Score finished predictions against the actuals collected since': '用之后采集到的实际值评估已到期的预测',
  'Backtest every enabled algorithm against the baselines': '对每个已启用的算法做回测并与基线比较',
  'Analyse what the Pods of every enabled module request against what they used, over seven windows':
    '按七个时间窗口分析每个已启用模块的 Pod 申请量与实际用量',
  'Recommendation mode: evaluate short-window and emergency replica protection':
    '长短期双 MAX 计算短期窗口均值，启用紧急保护时共用采样。长期历史模式跳过此任务。',
  'Resource Assessment: calculate the fixed formula of the resource analysis (P90, P95, P99 of the real use) for the modules that follow it, and for the others when the last one is old':
    '按 P90、P95、P99 或 MAX 计算长期历史建议，为长期历史、长短期双 MAX 和紧急保护提供基础副本数。',
  'Calculate the fixed formula of the resource analysis (P90, P95, P99 of the real use) for the modules that follow it, and for the others when the last one is old':
    '为采用固定公式的模块计算资源分析公式（实际用量的 P90、P95、P99），其他模块在上次结果过旧时计算',
  'Ask Prometheus for the usage of a node, Pod, workload or HPA before, at and after each change the operator reported, once the time after it has passed':
    '在变更后的时间到达后，向 Prometheus 查询 Operator 上报的每次变更前、变更时和变更后节点、Pod、工作负载或 HPA 的用量',
  'Delete the cluster events that are past their retention (system parameter cluster.retention_days, 3 days unless changed)':
    '删除超过保留期的集群事件（系统参数 cluster.retention_days，默认 3 天）',
  'Delete the cluster snapshots and the workload configuration history that are past their retention':
    '删除超过保留期的集群快照和工作负载配置历史'
};

/** the built-in roles, by code: [as seeded, in Chinese] */
export const ROLE_TEXTS: Record<string, { name: [string, string]; remark?: [string, string] }> = {
  ADMIN: { name: ['Administrator', '管理员'] },
  BIZ: {
    name: ['Business', '业务用户'],
    remark: [
      'Resource analysis and module management; the forecast mode, the recommendation mode, recommendations and execution and the monitoring metrics read only; the chat of the AI assistant. Nothing of the system or the AI configuration.',
      '资源分析和模块管理；预测模式、推荐模式、推荐与执行、监控指标只读；AI 助手聊天。不含系统管理和 AI 配置。'
    ]
  }
};

export function taskText(stored: string | null | undefined): string {
  const text = stored || '';
  return (chinese() && TASK_TEXTS[text]) || text;
}

export function roleName(role: { code?: string; name: string }): string {
  const seeded = ROLE_TEXTS[role.code || '']?.name;
  return chinese() && seeded && seeded[0] === role.name ? seeded[1] : role.name;
}

export function roleRemark(role: { code?: string; remark?: string }): string {
  const seeded = ROLE_TEXTS[role.code || '']?.remark;
  const remark = role.remark || '';
  return chinese() && seeded && seeded[0] === remark ? seeded[1] : remark;
}
