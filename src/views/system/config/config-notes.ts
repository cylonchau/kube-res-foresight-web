/**
 * The Chinese name and purpose of every system parameter; the database holds the English ones. A Go test (pkg/migration) fails when a
 * parameter is seeded without a note here.
 */
export interface ConfigNote {
  name: string;
  purpose: string;
}

const note = (name: string, purpose: string): ConfigNote => ({ name, purpose });

const band = (p: string, name: string) => ({
  [`analysis.rec_${p}_target_percent`]: note(
    `推荐：${name} 目标比例（占 Requests 的百分比）`,
    `推荐 Requests 时，${name} 使用量应该只占 Requests 的这么多。推荐的 Requests 是 P90、P95、P99 各自（使用量 ÷ 目标比例）里最大的一个。`
  ),
  [`analysis.rec_${p}_low_percent`]: note(
    `推荐：${name} 合理区间下限（占 Requests 的百分比）`,
    `${name} 使用量低于 Requests 的这个比例，说明 Requests 配多了（超配）。要小于上限。`
  ),
  [`analysis.rec_${p}_high_percent`]: note(
    `推荐：${name} 合理区间上限（占 Requests 的百分比）`,
    p === 'p99'
      ? 'P99 使用量高于 Requests 的这个比例时，尾部超出了合理区间：平时使用量是真实的就判欠配；平时使用量很低则是偶发高峰，不判超配也不下调。'
      : `${name} 使用量高于 Requests 的这个比例，说明 Requests 配少了（欠配）。`
  )
});

const analysis: Record<string, ConfigNote> = {
  ...band('p90', 'P90'),
  ...band('p95', 'P95'),
  ...band('p99', 'P99'),
  'analysis.rec_limit_factor_percent': note(
    '推荐：Limits 系数（P99 使用量的百分比）',
    '推荐的 Limits = P99 使用量 × 这个系数（120 = ×1.2），并且不低于推荐的 Requests（100-500）。'
  ),
  'analysis.rec_limit_guard_percent': note(
    '推荐：Limits 峰值占比上限（百分比）',
    '推荐的副本数下，所有 Pod 的 P99 使用量总和不得超过它们 Limits 总和的这个比例（30-100），防止副本被减得太少、峰值顶到 Limits；它也是结果风险判断里“峰值接近 Limits”的界线。模块可以在模块管理的计算系数里设自己的值。'
  ),
  'analysis.replica_scale_in_tolerance_percent': note(
    '推荐：副本缩容容差（百分比）',
    '副本数只有在使用量明显低于要降到的副本数时才降低：使用量最多要占降到副本数的（100 - 这个值）%（0-50）。使用量在某个副本数边缘小幅波动时，不会减一个又加回来。0 表示一算出更少就降。扩容没有这个容差，使用量超出现有副本数立即扩。'
  ),
  'analysis.guard_profile': note(
    '副本计算模式（0 兼容原设置，1 长期历史，2 长短期双 MAX，3 双 MAX 加紧急保护）',
    '默认 0，沿用已有开关，未启用保护时仅计算长期历史。1 跳过短期作业。2 比较长期与短期需求，忽略紧急阈值。3 额外计算紧急需求。双 MAX 还需选择旁路试算或参与推荐。'
  ),
  'analysis.guard_mode': note(
    '副本保护 · 运行方式（0 关闭，1 旁路试算，2 参与推荐）',
    '仅推荐模式生效，模块可覆盖。0 只用长期推荐。1 只展示试算，正式目标不变。2 可提高正式目标或暂缓缩容，实际执行仍需自动模式和安全检查。'
  ),
  'analysis.guard_memory': note(
    '副本保护 · 保护指标（0 仅 CPU，1 CPU 和内存）',
    '仅推荐模式生效，模块可覆盖。默认 0，只看 CPU。相同流量下，若增加副本后每个副本处理的请求变少、内存用量也下降，可设为 1。每个副本都加载完整模型或缓存时保留 0。'
  ),
  'analysis.guard_step': note(
    '副本保护 · 短期采样间隔（秒）',
    '仅推荐模式生效，模块可覆盖。默认 60 秒，可选 15、20、30 或 60 秒。不能短于指标模板步长。作业默认每分钟评估一次。'
  ),
  'analysis.guard_fast': note(
    '副本保护 · 短窗口时长（分钟）',
    '仅推荐模式生效，模块可覆盖。默认 5，范围 1～60。用于及时发现用量上涨，至少容纳两个采样点。'
  ),
  'analysis.guard_medium': note(
    '副本保护 · 中窗口时长（分钟）',
    '仅推荐模式生效，模块可覆盖。默认 15，范围 2～90。独立判断持续负载，时长须介于短窗口与长窗口之间。'
  ),
  'analysis.guard_slow': note(
    '副本保护 · 长窗口时长（分钟）',
    '仅推荐模式生效，模块可覆盖。默认 30，范围 3～120。须长于中窗口，且能容纳紧急保护所需的连续采样点。长期推荐周期不变。'
  ),
  'analysis.guard_coverage': note(
    '副本保护 · 最低有效采样比例（%）',
    '仅推荐模式生效，模块可覆盖。默认 80，范围 50～100。应有 5 个点时至少要有 4 个，且必须包含最新点。'
  ),
  'analysis.guard_cpu_target': note(
    '副本保护 · CPU 目标用量（占 Requests %）',
    '仅推荐模式生效，模块可覆盖。默认 85，范围 10～200。单 Pod CPU Requests 为 1 核时，按每个副本承担 0.85 核计算需求。'
  ),
  'analysis.guard_memory_target': note(
    '副本保护 · 内存目标用量（占 Requests %）',
    '仅推荐模式生效，模块可覆盖。默认 85，范围 10～100。开启内存保护后，单 Pod 内存 Requests 为 1 GiB 时按 0.85 GiB 计算需求。'
  ),
  'analysis.guard_cpu_alarm': note(
    '副本保护 · CPU 紧急阈值（占 Requests %）',
    '仅推荐模式生效，模块可覆盖。默认 95，范围 0～300。总用量连续达到所有副本 CPU Requests 总量的该比例时计算紧急需求。0 关闭。'
  ),
  'analysis.guard_memory_alarm': note(
    '副本保护 · 内存紧急阈值（占上限 %）',
    '仅推荐模式生效，模块可覆盖。默认 90，范围 0～100。按所有副本的内存上限之和判断。需要开启内存保护并设置内存上限。0 关闭。'
  ),
  'analysis.guard_confirm': note(
    '副本保护 · 短期扩容需连续确认几轮',
    '仅推荐模式生效，模块可覆盖。默认 2，范围 1～10。同一资源和窗口连续多轮需要扩容时，取这些轮次的最小需求。'
  ),
  'analysis.guard_points': note(
    '副本保护 · 紧急扩容需连续达标几个采样点',
    '仅推荐模式生效，模块可覆盖。默认 2，范围 2～10。连续多个采样点达到同一资源的紧急阈值时，按其中最低用量计算。'
  ),
  'analysis.guard_stable': note(
    '副本保护 · 扩容后额外缩容稳定期（分钟）',
    '仅推荐模式生效，模块可覆盖。范围 0～240，默认 0。设为 0 时，窗口需求回落后无需额外等待。设为正数时，保护触发后从所有窗口回落且无紧急压力时开始计时，连续稳定指定分钟后允许缩容。'
  ),
  'analysis.guard_short': note(
    '副本保护 · 按短期平均用量保护副本数（0 关闭，1 开启）',
    '仅推荐模式生效，模块可覆盖。默认 1。开启后取各有效窗口的最大需求作为缩容下限，扩容仍需连续确认。设为 0 后仍可按紧急阈值计算。'
  ),
  'analysis.rec_sustain_minutes': note(
    '推荐：持续时间窗口（分钟）',
    '推荐 Requests 和副本数用的 P90、P95、P99，取的是“持续使用量”：每个点是它之前这么多分钟的平均值（0-720）。比窗口短的峰值被摊开，不会抬高长期配置；持续超过窗口的高负载仍然算数。Limits 仍按原始峰值。0 表示按原始点取百分位。模块可以在模块管理的计算系数里设自己的值。'
  ),
  'analysis.resource_source_order': note(
    '资源大盘 Requests / Limits 的来源顺序',
    '资源大盘列表里每个模块单 Pod 的 Requests、Limits 先问谁：operator（Operator 上报的 Pod 模板，就是 Kubernetes 里实际配置的值）或 prometheus（模块绑定的指标模板），写成 operator,prometheus（默认）或 prometheus,operator。一个来源给不出某个数就换另一个；两个都没有时用 Operator 最近一次的上报（哪怕已过期，会标明）；仍没有就写缺失和两个来源各自的原因，不会显示成 0，也不会用推荐值代替。'
  ),
  'analysis.baseline_window_days': note(
    '推荐分析周期（天）',
    '判定超配/欠配和算出推荐 Requests、Limits 用的周期，取 1、7、15、30 天之一。它不随资源大盘选的图表窗口变化：30 天里只有一天的高峰不会决定推荐值。周期比这短的结果可信度降一级。模块在推荐模式的参数里选了“计算周期”就用模块的，没选才用这个。'
  ),
  'analysis.grade_severe_percent': note(
    '严重超配起点（百分比）',
    '超配的 Requests 里，比推荐值多出的部分占 Requests 的这个比例及以上为严重超配（10-100），要大于中度的比例。'
  ),
  'analysis.grade_moderate_percent': note(
    '中度超配起点（百分比）',
    '超配的 Requests 里，多出的部分达到这个比例为中度超配，低于它为轻度超配（5-99）。'
  ),
  'analysis.class_cpu_below_gib_per_core': note(
    '资源类型：CPU 密集型上限（每核内存 GiB）',
    '模块的 Pod 每需要 1 核 CPU 所需的内存少于这么多 GiB 时是 CPU 密集型（1-64）。8 核 8 GiB 是每核 1。介于它和内存密集型起点之间的模块是均衡型。'
  ),
  'analysis.class_memory_from_gib_per_core': note(
    '资源类型：内存密集型起点（每核内存 GiB）',
    '模块的 Pod 每需要 1 核 CPU 所需的内存达到这么多 GiB 时是内存密集型（1-128）。1 核 8 GiB 是每核 8。'
  ),
  'analysis.class_gpu_from_percent': note(
    '资源类型：GPU 密集型起点（单 Pod 占一张卡的百分比）',
    '按模块的计算口径，单个 Pod 至少用到一张 GPU 的这个比例（50 = 半张卡，200 = 两张卡）时是 GPU 密集型，不再看 CPU 和内存（1-10000）。设置了最少或默认 GPU 数量的模块也算 GPU 密集型。'
  ),
  'analysis.coverage_high_percent': note(
    '高可信度所需数据覆盖率（百分比）',
    '统计窗口里至少这么多时间有实测数据，结果才是高可信度（10-100）。'
  ),
  'analysis.coverage_medium_percent': note(
    '给出建议所需数据覆盖率（百分比）',
    '窗口里有数据的时间低于这个比例时可信度低、不给建议；达到它起为中可信度（5-99）。推荐模式的模块可以在自己的参数里选一个更低的“数据覆盖率”，低于这里的要求时它给出的是暂定值：只升不降。'
  ),
  'analysis.oom_uplift_percent': note(
    'OOM 上调系数（百分比）',
    '窗口内内存被 OOM 终止过时，建议值不低于“被终止时实测的工作集 × 这个比例”，也不低于现在的 Requests：不会建议下调（100-300）。'
  ),
  'analysis.overprovision_utilization_percent': note(
    '超配判定：利用率低于（百分比）',
    '窗口内 P95 使用量低于 Requests 的这个比例时，资源分析判定该 Pod 的 Requests 超配（5-95）。这是没有经过真实数据检验的起点值，请按实际观察调整。'
  ),
  'analysis.tight_utilization_percent': note(
    '偏紧判定：利用率高于（百分比）',
    '窗口内 P95 使用量高于 Requests 的这个比例时，资源分析判定 Requests 偏紧（50-100）：几乎没有给峰值留空间。这是没有经过真实数据检验的起点值。'
  ),
  'analysis.throttle_percent': note(
    'CPU 限流上限（百分比）',
    '窗口内 CPU 被限流的时间超过这个比例时，使用量低估了实际需要：不判定超配，也不建议下调（1-100）。需要模块上有限流指标（k8s_cpu_throttle，每秒被限流的秒数）。'
  ),
  'analysis.result_retention_days': note(
    '分析结果保留天数',
    '超配分析的存档结果保留多久（1-3650）。定时分析每次运行为每个模块的每种资源写入七个窗口的结果。'
  )
};

const sys: Record<string, ConfigNote> = {
  'sys.auth.access_token_minutes': note(
    '访问令牌有效期（分钟）',
    '登录后访问令牌多久过期；过期前网页会用刷新令牌换新的。'
  ),
  'sys.auth.refresh_token_days': note('刷新令牌有效期（天）', '超过这么多天没有换新令牌的登录失效，需要重新登录。'),
  'sys.auth.login_failure_threshold': note(
    '触发验证码的登录失败次数',
    '在统计时间内失败达到这个次数后，该账号和来源地址登录时要先通过验证码（1-100）。'
  ),
  'sys.auth.login_failure_window_minutes': note(
    '登录失败统计时间（分钟）',
    '一次登录失败在多长时间内计入验证码阈值（1-1440）。'
  ),
  'sys.login_log.retention_days': note('登录日志保留天数', '服务器每小时删除早于这个天数的登录记录。'),
  'sys.operation_log.retention_days': note('操作日志保留天数', '早于这个天数的操作日志由服务器定时删除。'),
  'platform.public_url': note(
    '平台访问地址',
    '用户访问本平台的地址（如 https://fcst.example.com）。Grafana 仪表盘用它链回某个工作负载的资源大盘；留空则不生成这类链接。'
  )
};

const ui: Record<string, ConfigNote> = {
  'ui.table.default_visible_columns': note(
    '表格默认显示列数',
    '列表第一次打开时默认显示的列数；结构列和统计列不占名额。用户在列设置里保存过自己的选择后以保存的为准。'
  ),
  'ui.request_timeout_seconds': note(
    '浏览器请求超时（秒）',
    '网页等一个普通请求多久后放弃并提示。已知耗时长的请求（手动执行流程步骤、变更预览、向 AI 助手提问）改为等“网关超时 + 10 秒”，让平台的回答先到。把它调长并不能解决页面慢（10-600）。'
  ),
  'ui.request_retries': note(
    '浏览器读请求重试次数',
    '读请求（GET）因网络错误、502 或 503 失败时网页再试几次，平台重启或发布的瞬间就是这种表现。超时和 504 不会重试，那只会把慢操作再做一遍。0 表示关闭（0-3）。'
  )
};

const http: Record<string, ConfigNote> = {
  'http.gateway_timeout_seconds': note(
    '网关读超时（秒）',
    '平台前面的网关或 Ingress 等应答多久（读超时，常见默认 60）。平台看不到这个值，需要在这里填写。一次请求内要完成的操作（手动执行流程步骤、变更预览、向 AI 助手提问）会提前 5 秒停止并说明原因，而不是被网关直接返回 504。调大网关超时后这里改成同样的数（10-3600）。'
  ),
  'http.slow_request_seconds': note(
    '慢请求日志阈值（秒）',
    '耗时超过它的请求会记入日志（方法、路由、状态、耗时、请求 ID），客户端或网关在应答前放弃的请求也一样，用来定位 502、504 背后是哪个页面。0 表示不记录（0-600）。'
  ),
  'http.list_query_seconds': note(
    '读请求时间上限（秒）',
    '一个读请求（列表、报表、图表）最长执行时间。超时后平台停止它、取消它发出的数据库语句，并在网关断开连接前返回带原因的 504。读得最多的页面（预测结果、推荐与执行）最容易达到上限：缩小时间范围或加筛选条件；在 http.gateway_timeout_seconds 允许的范围内可以调大（3-600）。'
  ),
  'http.heavy_read_wait_seconds': note(
    '重型读取单次等待（秒）',
    '向 Prometheus 读取长时间窗口（模块资源分析、资源大盘、集群指标）时，一个请求最多等这么久。到时还没完成，平台返回“计算中”和进度，自己继续计算，页面接着询问直到拿到结果。等待短可以让请求不超过前面任何网关的超时，不会因为等待出现 504；它同时不超过读请求时间上限和网关超时（3-120）。'
  ),
  'http.background_read_seconds': note(
    '重型读取后台时间（秒）',
    '长时间窗口的读取在读请求时间上限内能完成就直接返回；完不成时请求返回“计算中”，读取在后台最多再继续这么久，页面反复询问，算好后拿到结果，而不是以 504 丢掉已做的工作。期间相同的请求合并为一次。实际能力受单个数据源同时可执行的查询数限制（30-3600）。'
  ),
  'http.list_search_days': note(
    '文本搜索默认时间范围（天）',
    '扩缩容记录、准入记录、降级记录里按文字搜索且没有给时间范围时，只回查这么多天（文字无法走索引，时间可以）。页面会注明；要查更早的请选择时间范围（1-365）。'
  ),
  'http.summary_window_hours': note(
    '汇总统计时间范围（小时）',
    '汇总页面（如算法运行情况）在请求没有给时间范围时统计最近这么多小时：对持续增长的表做总计是页面最慢的读取。页面会注明；要看更早的请选择时间范围（1-720）。'
  ),
  'cache.result_minutes': note(
    '重型报表结果缓存（分钟）',
    '效果报告、资源分析、变更预览和从 Prometheus 读取的分位数，在源数据没有变化时留给下一个相同请求使用（Prometheus 分位数最多 5 分钟，因为它的数据一直在变）。计算过程中到达的相同请求等待同一次计算。0 表示不缓存（0-720）。'
  )
};

const forecast: Record<string, ConfigNote> = {
  'forecast.allow_admission_mode': note(
    '允许准入模式',
    '只有在目标集群验证过 Kyverno 策略后才设为 true；在此之前模块不能切到准入模式。'
  ),
  'forecast.allow_auto_mode': note(
    '允许自动模式',
    '只有在目标集群验证过 kube-res-foresight-operator 能正常扩缩容和故障恢复后才设为 true；在此之前模块不能切到自动模式。'
  ),
  'forecast.resource_change_ratio': note(
    'Pod 规格变更阈值（百分比）',
    '预测值与当前 Pod 的 CPU、内存规格（Requests）相差超过这个百分比时才改写规格，差得少就保持。副本数不受影响，每个周期随预测变化。'
  ),
  'forecast.resource_hold_hours': note(
    'Pod 规格下调等待（小时）',
    'Pod 的 CPU、内存规格要生效满这么多小时才允许下调；上调、固定周期、旁路和 OOM 保护立即生效。'
  ),
  'forecast.snapshot_max_per_module': note(
    '每个模块保留的推荐快照数',
    '每个模块保留多少条推荐快照（第一条、每次变化、至少每小时一条），超出的删最旧的。当前推荐永远不删。'
  ),
  'forecast.decision_max_age_seconds': note(
    'Operator 决策最大时效（秒）',
    'Operator 读到的推荐最多可以有多旧。存档的推荐更旧时，平台先采集新样本、预测并重新决策再应答，让副本数跟随现在的负载而不是上一次定时任务时的负载。0 表示关闭，Operator 读定时任务存下的结果。'
  ),
  'forecast.decision_refresh_wait_seconds': note(
    'Operator 请求等待刷新时间（秒）',
    '存档推荐超过 forecast.decision_max_age_seconds 时，Operator 的请求最多等平台重新生成推荐这么久；到时就返回存档的推荐，刷新在后台继续。它总是低于 operator.request_timeout_seconds，保证应答赶在 Operator 挂断之前（1-120）。'
  ),
  'forecast.decision_forecast_max_age_seconds': note(
    '刷新决策时复用预测的时效（秒）',
    'Operator 询问而存档推荐过旧时，平台按最新实测负载重新决策。定时任务做出的预测不超过这个时效就直接复用，只有更旧（例如定时任务没在运行）时才重新跑全部算法。应大于 forecast.run 的周期，避免两次定时运行之间重复执行算法（60-86400）。'
  ),
  'forecast.emergency_scale_up': note(
    '实时负载紧急扩容',
    '现在实测负载需要的副本数多于预测给出的和正在生效的副本数时，平台把数量提高到负载所需并标记为紧急，Operator 立即执行、不等冷却也不受步长限制。false 表示只按预测决定。'
  ),
  'forecast.consensus_up_quantile': note(
    '扩容共识分位数',
    '多个算法给出的副本数按可信度加权取分位数合成一个，范围 0.5～1。扩容时取这个比例的可信度能覆盖的数量：越高越早给容量，越低越跟随多数。'
  ),
  'forecast.consensus_down_quantile': note(
    '缩容共识分位数',
    '与扩容分位数相同，用于下降：缩容需要这个比例的可信度同意“更少的副本在整个预测范围内够用”，并且现在实测的负载也放得下。'
  ),
  'forecast.lead_pod_ready_seconds': note(
    '提前扩容：Pod 就绪时间（秒）',
    'Pod 从扩容到 Ready 所需的秒数（拉镜像、启动、探针）。它决定提前多久按负载申请副本，直到该模块测到足够多次扩容为止，之后用实测的 P90。'
  ),
  'forecast.lead_node_provision_seconds': note(
    '提前扩容：节点准备时间（秒）',
    '新 Pod 放不下时集群增加节点所需的秒数（Cluster Autoscaler）。在模块实测扩容次数不足时加到 Pod 就绪时间上；节点总是够用时填 0。'
  ),
  'forecast.lead_cover_factor': note(
    '预测覆盖提前量的倍数',
    '预测要向前覆盖几倍的提前量（从扩容决策到新副本接流量的时间：Pod 就绪、决策等待和迟到余量）。预测周期更短的模块也会预测到这么远，保证扩容要应对的负载在视野内。1 表示只到提前量结束处；取 1～6。'
  ),
  'forecast.lead_percentile': note(
    '提前量百分位（百分比）',
    '提前量由实测的 Pod 就绪时间和近期扩容的迟到时间组成，两者都取这个百分位：90 即 P90，99 更早更保守，50 为中位数（1-99）。'
  ),
  'forecast.judge_percentile': note(
    '延迟评判百分位（百分比）',
    '效果报告的延迟指标展示并对照目标评判时，取迟到扩容的迟到时间和预测峰值低估量的这个百分位（1-99）。'
  ),
  'forecast.uncertainty_percentile': note(
    '预测不确定性百分位（百分比）',
    '动态副本计算时，按算法近期低估真实峰值的幅度抬高预测峰值，这里是取这些缺口的哪个百分位。越高预留容量越多（1-99）。'
  ),
  'forecast.slo_capacity_target_percent': note(
    '容量 SLO 目标（百分比）',
    '模块的容量 SLO 是实测时间里“就绪副本不少于实测负载所需（按目标利用率、不加安全余量）”的时间占比。达到这个百分比时效果报告判定达标。它是容量目标，不是延迟或错误率目标（50-100）。'
  ),
  'forecast.min_seasons': note(
    '周期类算法所需的历史周期数',
    '季节类算法（seasonal naive、seasonal profile、MSTL、带季节的 Holt-Winters 或 Theta）从历史里学习一天或一周的形状。只有历史包含它学习的最长周期至少这么多次重复时它才能参与决策（3 = 日周期需三天，周周期需三周）：只学过一天的形状就是那一天，它预见的高峰可能只是那天的故障。模块固定使用的算法不受限（1-30）。'
  ),
  'forecast.short_term_recent_minutes': note(
    '短期修正：最近分钟数',
    '把最新这些分钟的实测值与长记忆算法（seasonal profile、历史百分位、seasonal naive、MSTL、Holt-Winters、峰值包络）本应给出的预测比较；它没看到的上涨会加到预测上并逐渐衰减。0 关闭修正（至少用三个点）。修改它会改变这些算法的模型版本，需要重新回测后才会被采用。'
  ),
  'forecast.short_term_trigger': note(
    '短期修正：触发比例',
    '与长周期预测的差距超过近期负载的这个比例才修正（落在此前平稳段两倍噪声以内的差距不修正）。取 0.01～5。'
  ),
  'forecast.short_term_fade_minutes': note(
    '短期修正：衰减分钟数',
    '修正量沿预测方向的半衰期（分钟）：突发逐渐回到当天的曲线形状。取 1～1440。'
  ),
  'forecast.short_term_down_share': note(
    '短期修正：下降跟随比例',
    '实测低于长周期预测时跟随多少。0 表示从不下调预测（本来就偏高预测的算法，如百分位或包络，保持偏高）；1 表示完全跟随。'
  ),
  'forecast.history_retention_days': note(
    '预测历史保留天数',
    '预测历史保留多久：预测值、训练、回测、实测评估、推荐、Operator 上报、准入记录和扩容记录。每小时删除更旧的。0 表示按内置期限（预测、训练、上报和记录 30 天；回测、评估和推荐 180 天）。快照和算法评估另有各自的数量上限。动态副本的不确定性要依据一个月的评估时，不要低于 7 天。'
  ),
  'forecast.prediction_retention_days': note(
    '预测值保留天数',
    '存档预测值保留多少天（1-365）。它是平台最大的表：每个算法预测每个模块的每个指标，行数约为（每天步数）×（算法数）×（指标数）×（天数）。预测与实际对比图最多回看这么远，评估在几小时内给一次运行打分。只有最近一天保留每一步（见 forecast.prediction_coarsen_after_hours），所以按默认 15 分钟，30 天的行数约等于每步全留 3.6 天。forecast.history_retention_days 设置了且更小时以它为准。'
  ),
  'forecast.prediction_thin_after_hours': note(
    '清理被替换预测的起始时间（小时）',
    '预测运行相互重叠（每 5 分钟预测 15 分钟时，每个目标时刻有三条预测），读取时只用目标时刻之前最新的那条。每小时的清理删除至少这么旧的被替换预测，让最大的表只保留一小部分行。应明显大于评估打分所需的小时数，否则评估时剩下的数据不完整（1-720）。'
  ),
  'forecast.prediction_coarsen_after_hours': note(
    '逐步保留预测的时长（小时）',
    '这么多小时内的预测每一步都保留；更旧的按下一项稀疏为每若干分钟一条（1-720）。应明显大于评估打分所需的小时数。'
  ),
  'forecast.prediction_coarsen_minutes': note(
    '之后的预测分辨率（分钟）',
    '超过上面的时长后，每个模块的每个算法、指标按目标时刻每这么多分钟保留一条预测，其余由每小时清理删除（0-1440）。0 表示保留每一步直到到期。1 分钟步长一天是 1440 行，15 分钟是 96 行。'
  ),
  'forecast.prune_budget_seconds': note(
    '单次清理预测的时间上限（秒）',
    '每小时清理按每批一万行删除过期预测，最长持续这么久，剩下的下次再删。一次删几百万行是长事务，运行时会拖慢页面。预测表明显滞后于保留期限时调大，数据库繁忙时调小（10-3600）。'
  ),
  'forecast.reuse_minutes': note(
    '相同输入复用预测（分钟）',
    '历史数据、算法参数和模型版本都与上一次相同时，这么多分钟内不重新计算和存储，沿用上一次预测；超过后无论输入如何都重新计算。调用外部模型服务的算法从不复用。0 表示每次都计算（0-720）。'
  ),
  'forecast.evaluation_max_per_module': note(
    '每个模块保留的实测评估数',
    '每个模块保留多少条实测评估（到期预测与实际负载的对比），保留最新的；每小时任务删除更旧的，使评估页面保持轻快。至少 100。'
  ),
  'forecast.score_max_per_module': note(
    '每个模块保留的算法评估次数',
    '算法评分记录里每个模块保留多少次评估（一次评估对该模块的全部算法打分），超出的自动删最旧的，例如 30 或 300。'
  ),
  'forecast.pipeline_timeout_seconds': note(
    '手动流程步骤超时（秒）',
    '在页面上手动触发的步骤（采集、预测、回测、评估、运行）最长执行时间（10-3600）。'
  ),
  'forecast.preview_budget_seconds': note(
    '变更预览时间上限（秒）',
    '变更预览回放历史最长执行时间；超出时拒绝并提示，不会返回算到一半的结果（5-600）。'
  ),
  'forecast.refresh_budget_seconds': note(
    '推荐刷新时间上限（秒）',
    '刷新一个模块（采集、全部算法预测、决策）最长执行时间。刷新独立运行，不依赖发起它的 Operator 请求（10-3600）。'
  ),
  'forecast.train_budget_seconds': note(
    '单个算法预测时间上限（秒）',
    '算法没有在算法页面单独设置时间上限时，一次预测最长执行时间（5-3600）。'
  ),
  'forecast.fine_tune_budget_seconds': note(
    '模型服务微调时间上限（秒）',
    '向模型服务提交一次微调请求的最长时间。微调在后台进行，预测不等待它（30-86400）。'
  ),
  'forecast.prometheus_subquery_points': note(
    '单次分位数查询的 Prometheus 点数',
    '分析窗口内一个指标计算 P50、P90、P95、P99、Max 最多使用的点数。步长 = 窗口 ÷ 点数，向上取指标模板步长的整数倍且不小于它：7 天 1500 点是 403 秒，模板步长 60 秒时取 420 秒。点数多能发现更短的峰值但 Prometheus 更慢，点数少更快、更平滑（100-11000）。'
  ),
  'forecast.prometheus_total_concurrency': note(
    '单个数据源同时执行的查询数',
    '平台对一个数据源同时执行的范围查询上限（页面、采集、查询测试合计）。数据源的最大并发限制单次读取，这里限制全部读取，避免很多人同时打开历史页面时让 Prometheus 对所有人都变慢。查询排队等待，随所在请求一起放弃。Prometheus 空闲而查询在排队时调大，Prometheus 吃力时调小（1-64）。'
  ),
  'recommendation.evaluation_hours': note(
    '推荐模式：评估时长（小时）',
    '推荐模式的结果在计算后这么多小时内与 Pod 实际用量对照，结论存为实际评估记录。每个模块每个时段评估一条结果（1-168）。1 小时意味着首次计算一小时后出现第一批记录；24 表示用一整天检验每条结果。'
  ),
  'recommendation.history_days': note(
    '推荐模式：历史保留天数',
    '推荐模式每个周期的结果和周期记录保留多久（1-90）。每个模块每周期存四条结果（P90、P95、P99、MAX）。实际评估记录保留 180 天。'
  )
};

const operator: Record<string, ConfigNote> = {
  'operator.request_timeout_seconds': note(
    'Operator 请求超时（秒）',
    'Operator 等平台一次应答多久，超过就视为平台不可达，按记住的内容继续运行。forecast.decision_refresh_wait_seconds 应小于它（1-120）。'
  ),
  'operator.sync_interval_seconds': note(
    'Operator 模块同步间隔（秒）',
    'Operator 多久读取一次平台的模块并应用副本数（5-3600）。'
  ),
  'operator.settings_refresh_seconds': note(
    'Operator 参数刷新间隔（秒）',
    'Operator 多久向平台重新读取这组参数；平台不可达时沿用上一次的值（10-3600）。'
  ),
  'operator.decision_cache_ttl_seconds': note(
    'Operator 决策缓存有效期（秒）',
    '平台不可达时，距上次应答多久以内 Operator 仍可按记住的决策执行（副本数只能向它增加，不会减少）。0 关闭缓存（0-86400）。'
  ),
  'operator.module_cache_ttl_seconds': note(
    'Operator 模块列表缓存有效期（秒）',
    '平台不可达时上一次读到的模块列表（上下限、步长与冷却、降级默认值）沿用多久。应长于决策缓存，决策过期后的安全降级仍有模块的上下限和默认值可用（0-604800）。'
  ),
  'operator.degrade_hold_seconds': note(
    'Operator 降级前保持时间（秒）',
    '平台不可达且没有可用的记忆决策时（已过期，或 Operator 在中断期间重启），先保持当前副本数这么久，再应用模块的降级默认副本数。中断时间短于“决策缓存 + 保持时间”时什么都不改变。0 表示立即应用默认值（0-86400）。'
  ),
  'operator.degrade_cooldown_seconds': note(
    'Operator 降级冷却时间（秒）',
    '保持时间结束后，降级默认副本数在这段时间内最多应用一次（每次仍不超过模块的单次步长），长时间中断时工作负载分步调整而不是一次跳变。0 表示按模块自己的扩容冷却时间（0-86400）。'
  ),
  'operator.recover_answers': note(
    '恢复缩容所需连续应答次数',
    '中断后平台恢复时，要连续应答这么多次（并满足下一项的稳定时间）才允许缩容；扩容立即跟随（1-100）。'
  ),
  'operator.recover_stable_seconds': note(
    '恢复后稳定观察时间（秒）',
    '中断后平台要持续应答这么久并达到上面的次数，才允许缩容；扩容立即跟随。0 表示不设时间条件（0-86400）。'
  )
};

const assistant: Record<string, ConfigNote> = {
  'assistant.enabled': note(
    '启用 AI 助手',
    '对所有人启用或禁用 AI 助手（页头右上角的对话窗口）。它使用的语言模型在“AI 配置 > 模型管理”里设置。'
  ),
  'assistant.redact_names': note(
    'AI 助手名称脱敏',
    '设为 true 时，发给语言模型的内容里模块、命名空间、工作负载名称替换为代号（module-1、namespace-2、workload-3），用户看到的回答里换回原名。凭据从不发送。默认关闭：名称发给模型，它才能说清指的是哪个模块。少于三个字符的名称不替换。'
  ),
  'assistant.conversation_retention_days': note(
    'AI 对话保留天数',
    'AI 助手的一段对话在最后一条消息之后保留多少天，每小时清理删除超期未活动的对话及消息。对话只有本人能在聊天里看到；审计（AI 配置 > 审计）也按自己更短的期限保存问题和回答（1-3650）。'
  ),
  'assistant.audit_retention_days': note(
    'AI 审计保留天数',
    'AI 助手审计记录保留多少天：谁提问、从哪个页面、用什么模型和模式、问题与回答、读取了哪些工具（含截断的返回）或拒绝了什么、耗时和 token 数。每小时清理删除超期记录（1-3650）。'
  ),
  'assistant.async_retention_hours': note(
    '后台任务保留时间（小时）',
    '助手已完成的后台任务（后台回答的问题）连同回答保留多少小时，供提问人回来查看；每小时清理删除更旧的（1-720）。'
  )
};

const cluster: Record<string, ConfigNote> = {
  // a mark an upgrade left among the parameters
  'upgrade.module_cluster_index': note(
    '升级标记：模块工作负载索引含集群',
    '模块的工作负载唯一索引重建为包含集群时写下的标记，使同一个工作负载可以在两个集群里各建一个模块。请不要删除。'
  ),
  'cluster.name': note(
    '集群名称',
    'Operator 上报的集群名称。它出现在节点与工作负载数据、资源页面上，并作为 Grafana 仪表盘的 cluster 变量。'
  ),
  'cluster.datasource_id': note(
    '集群指标数据源（ID）',
    '资源大盘的集群和节点指标向哪个 Prometheus 数据源查询。0 表示用第一个有指标来源的已启用模块的数据源。'
  ),
  'cluster.collect_events': note(
    '采集集群事件',
    'Operator 是否上报所在集群的 Kubernetes 事件（true / false）。事件是节点、Pod、工作负载和自动扩缩器变化的原因。关闭后一分钟内所有 Operator 停止上报，已保存的保留到超过 cluster.retention_days。'
  ),
  'cluster.collect_changes': note(
    '采集集群变更',
    'Operator 是否上报节点、Pod、工作负载和 HPA 的状态变化（true / false）：节点未就绪、Pod 重启或被驱逐、工作负载副本数变化、HPA 做出决定。关闭后一分钟内停止上报，已保存的保留到超过 cluster.retention_days。'
  ),
  'cluster.retention_days': note(
    '集群事件保留天数',
    'Operator 上报的 Kubernetes 事件保留多少天，更旧的由任务 cluster.prune 删除（1-365）。时间越长行数越多。'
  ),
  'cluster.event_rules': note(
    '集群事件归因规则',
    '判断事件里是谁做了这件事的规则，优先于内置规则。JSON 列表，例如 [{"name":"acme-cloud","component":"acme-node-lifecycle","origin":"auto","category":"cloud"}]。component、reason、kind 用于匹配事件（名称，或首尾带 * 的名称）；origin 取 auto 或 manual；category 为自由文本。用它让平台认识别的云或自动扩缩器，或标明某类事件是人工操作。列表格式错误时忽略并用内置规则。'
  ),
  'cluster.event_skip_reasons': note(
    '不上报的事件原因',
    'Operator 不上报的事件原因（逗号分隔），这类事件很多且说明不了变化原因（拉取、创建、启动容器等）。留空表示全部上报。'
  ),
  'cluster.usage_before_seconds': note(
    '变更前用量查询时间（秒）',
    '节点、Pod、工作负载或 HPA 发生变化时，除变化时刻外还向 Prometheus 查询变化前这么久的用量（30-3600）。'
  ),
  'cluster.usage_after_seconds': note('变更后用量查询时间（秒）', '变化后多久查询用量；到时间后补填结果（30-3600）。'),
  'inventory.snapshot_retention_days': note(
    '集群快照保留天数',
    'Operator 上报的节点快照和副本快照保留多少天（就绪节点和 HPA 副本趋势）。最新一次上报代表集群现状，不受清理影响（1-365）。'
  ),
  'inventory.change_retention_days': note(
    '工作负载配置变更保留天数',
    '工作负载副本数、容器 Requests/Limits 和 HPA 上下限的变更历史保留多少天（1-3650）。'
  ),
  'grafana.base_url': note(
    'Grafana 地址',
    '你的 Grafana 地址（https://grafana.example.com）。设置后资源页面上的集群、节点、工作负载和 Pod 有“在 Grafana 中打开”链接；留空隐藏链接。'
  ),
  'grafana.dashboard_uid': note(
    'Grafana 仪表盘 UID',
    '你的 Grafana 里资源仪表盘的 uid（平台生成的仪表盘默认保持它自带的 uid）。'
  )
};

const ldap: Record<string, ConfigNote> = {
  'ldap.enabled': note('启用 LDAP', '开启后目录账号可以登录；启用时会检查目录连接。本地账号始终用本地密码认证。'),
  'ldap.url': note(
    'LDAP 地址',
    '使用 ldaps:// 直连 TLS，或使用 ldap:// 并开启 StartTLS。不接受明文 ldap://，密码不会明文传输。'
  ),
  'ldap.start_tls': note('LDAP StartTLS', '用 ldap:// 连接时通过 StartTLS 加密。'),
  'ldap.skip_verify': note('跳过 TLS 证书校验', '设为 true 时不校验目录服务器的证书，连接可能被冒充。'),
  'ldap.ca_cert': note('LDAP CA 证书', '校验目录服务器证书用的 CA 证书（PEM）；留空使用系统信任的证书。'),
  'ldap.timeout_seconds': note('LDAP 超时（秒）', '连接和查询目录的超时时间。'),
  'ldap.bind_dn': note('Bind DN', '平台用来搜索用户和组的账号 DN。'),
  'ldap.bind_password': note('Bind 密码', '上述账号的密码，加密保存，不回显。'),
  'ldap.user_base_dn': note('用户搜索 Base DN', '从这个节点向下搜索登录用户。'),
  'ldap.user_filter': note(
    '用户过滤器',
    '必须包含一个 %s，登录名会被转义后替换到这里。例如 (&(objectClass=person)(uid=%s))；Active Directory 可用 sAMAccountName。'
  ),
  'ldap.display_name_attr': note('显示名属性', '读取用户显示名的目录属性。'),
  'ldap.email_attr': note('邮箱属性', '读取用户邮箱的目录属性。'),
  'ldap.phone_attr': note('电话属性', '读取用户电话的目录属性。'),
  'ldap.member_of_attr': note('所属组属性', '用户条目上列出所属组的属性（如 memberOf）。'),
  'ldap.group_base_dn': note('组搜索 Base DN', '从这个节点向下搜索用户所在的组。'),
  'ldap.group_filter': note(
    '组过滤器',
    '%s 会被替换为用户 DN，%u 会被替换为登录名。例如 (&(objectClass=groupOfNames)(member=%s))。'
  ),
  'ldap.group_name_attr': note('组名属性', '组条目上作为组名的属性。'),
  'ldap.group_role_mappings': note(
    '组到角色的映射',
    '目录组到平台角色的映射。用户属于多个组时取所有映射角色；没有任何映射时使用默认角色。只在账号还没有角色时（首次登录）授权。'
  ),
  'ldap.default_role_code': note('默认角色', '不属于任何已映射组的用户获得该角色；留空表示这类用户被拒绝登录。')
};

const notify: Record<string, ConfigNote> = {
  'notify.email.host': note('SMTP 服务器', '邮件通知通道（SMTP）的服务器地址，例如 AI 定时任务发送报告时使用。'),
  'notify.email.port': note('SMTP 端口', 'SMTP 服务器端口：starttls 用 587，tls 用 465，不加密用 25。'),
  'notify.email.security': note(
    '邮件加密方式',
    'starttls、tls 或 none。只有 starttls 或 tls（或本机服务器）才发送用户名和密码。'
  ),
  'notify.email.skip_verify': note(
    '跳过邮件证书校验',
    '设为 true 时不校验 SMTP 服务器证书（用于自签名证书），连接可能被冒充。'
  ),
  'notify.email.username': note('SMTP 账号', '登录 SMTP 服务器的账号；服务器不需要认证时留空。'),
  'notify.email.password': note('SMTP 密码', '账号密码，加密保存，不回显。'),
  'notify.email.from': note(
    '发件人',
    '邮件的发件地址，例如 reports@example.com 或 "kube-res-foresight <reports@example.com>"。'
  ),
  'notify.email.timeout_seconds': note(
    '邮件投递超时（秒）',
    '一封邮件交给 SMTP 服务器的最长时间：连接、登录和发送（5-300）。'
  )
};

/** what each query of the resource pages and the generated Grafana dashboard reads, and what its answer has to look like */
const QUERIES: Record<string, [title: string, shape: 'sum' | 'node' | 'pod' | 'container' | 'variable']> = {
  cluster_allocatable_cpu: ['集群可分配 CPU（核）', 'sum'],
  cluster_allocatable_memory: ['集群可分配内存', 'sum'],
  cluster_nodes: ['节点数', 'sum'],
  cluster_nodes_ready: ['就绪节点数', 'sum'],
  cluster_pods: ['运行中的 Pod 数', 'sum'],
  cluster_requests_cpu: ['集群已申请 CPU（核）', 'sum'],
  cluster_requests_memory: ['集群已申请内存', 'sum'],
  cluster_used_cpu: ['集群已用 CPU（核）', 'sum'],
  cluster_used_memory: ['集群已用内存（工作集）', 'sum'],
  container_cpu_usage: ['容器已用 CPU（核）', 'container'],
  container_memory_limit: ['容器内存 Limit', 'container'],
  container_memory_usage: ['容器已用内存（工作集）', 'container'],
  jvm_gc_count: ['JVM GC 次数（每秒）', 'sum'],
  jvm_gc_pause: ['JVM GC 暂停时间（秒/秒）', 'sum'],
  jvm_heap_committed: ['JVM 堆已提交', 'sum'],
  jvm_heap_max: ['JVM 堆上限', 'sum'],
  jvm_heap_used: ['JVM 堆已用', 'sum'],
  jvm_nonheap_committed: ['JVM 非堆已提交', 'sum'],
  jvm_nonheap_max: ['JVM 非堆上限', 'sum'],
  jvm_nonheap_used: ['JVM 非堆已用', 'sum'],
  jvm_threads: ['JVM 存活线程数', 'sum'],
  node_cpu_allocatable: ['节点可分配 CPU（核）', 'node'],
  node_cpu_requests: ['节点已申请 CPU（核）', 'node'],
  node_cpu_usage: ['节点已用 CPU（核）', 'node'],
  node_memory_allocatable: ['节点可分配内存', 'node'],
  node_memory_requests: ['节点已申请内存', 'node'],
  node_memory_usage: ['节点已用内存（工作集）', 'node'],
  node_ready: ['节点就绪', 'node'],
  pod_cpu_usage: ['Pod 已用 CPU（核）', 'pod'],
  pod_memory_usage: ['Pod 已用内存（工作集）', 'pod'],
  pod_restarts: ['Pod 重启次数', 'pod'],
  var_container: ['变量：容器', 'variable'],
  var_namespace: ['变量：命名空间', 'variable'],
  var_node: ['变量：节点', 'variable'],
  var_pod: ['变量：Pod', 'variable'],
  var_workload: ['变量：工作负载', 'variable'],
  workload_cpu_limits: ['工作负载 CPU Limits（核）', 'sum'],
  workload_cpu_requests: ['工作负载 CPU Requests（核）', 'sum'],
  workload_cpu_throttle: ['工作负载 CPU 限流（秒/秒）', 'sum'],
  workload_cpu_usage: ['工作负载已用 CPU（核）', 'sum'],
  workload_memory_limits: ['工作负载内存 Limits', 'sum'],
  workload_memory_requests: ['工作负载内存 Requests', 'sum'],
  workload_memory_usage: ['工作负载已用内存（工作集）', 'sum'],
  workload_oom: ['工作负载 OOM 次数', 'sum'],
  workload_replicas: ['工作负载就绪副本数', 'sum']
};

const SHAPES = {
  sum: '结果必须是一条序列（用 sum 求和）。',
  node: '每个节点返回一条序列，并带节点标签。',
  pod: '每个 Pod 返回一条序列，并带 pod 标签。',
  container: '每个容器返回一条序列，并带容器标签。',
  variable: '它填充 Grafana 仪表盘的变量：按 Grafana 的 label_values(...) 写法填写。'
} as const;

const query: Record<string, ConfigNote> = Object.fromEntries(
  Object.entries(QUERIES).map(([key, [title, shape]]) => [
    `query.${key}`,
    note(
      `PromQL：${title}`,
      `资源页面和 Grafana 仪表盘上“${title}”使用的查询（两处读同一条）。默认值按常见指标名编写，指标名不同时请改成自己的。变量 $cluster $namespace $workload $pod $node $container 在 Grafana 中由其变量填充，平台查询时填 .*（全部）。${SHAPES[shape]}`
    )
  ])
);

export const CONFIG_NOTES: Record<string, ConfigNote> = {
  ...analysis,
  ...sys,
  ...ui,
  ...http,
  ...forecast,
  ...operator,
  ...assistant,
  ...cluster,
  ...ldap,
  ...notify,
  ...query
};
