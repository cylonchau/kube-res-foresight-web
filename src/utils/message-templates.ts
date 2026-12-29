/**
 * The messages of the platform and the operator as the Go code writes them (the %s, %d, %q and %w of a format kept), each with its Chinese
 * wording; {1}, {2}, ... are what stood in the first, second, ... of them. A Go test (pkg/app/server/api) fails when a message of the API
 * has no entry.
 */
export const MESSAGE_TEMPLATES: [string, string][] = [
  [
    'invalid replica protection windows, step or switches',
    '请检查副本保护窗口是否递增、采样间隔能否整除 60 秒，并至少开启一项保护'
  ],
  [
    'invalid replica protection setting: check ranges, step, windows and enabled paths',
    '副本保护参数无效，请检查取值范围、采样间隔、窗口顺序及开关'
  ],
  ['invalid rec_protection', '副本保护配置格式无效'],
  ['invalid rec_protection parameter %q', '副本保护参数 {1} 无效'],
  ['missing value for rec_protection parameter %q', '请填写副本保护参数 {1} 的值'],
  ['replica protection evidence expired', '副本保护采样已过期，维持当前副本数'],
  ['replica protection configuration unavailable', '无法读取副本保护配置'],
  ['waiting for a recommendation under the current replica protection settings', '等待使用当前副本保护配置重新计算'],
  [
    'replica guard: baseline %d, short %d, emergency %d, target %d, hold scale-in %t',
    '长期建议 {1}，短期需求 {2}，紧急需求 {3}，目标 {4}，暂缓缩容 {5}'
  ],
  // app/middleware/deadline.go
  [
    'page %d is too deep: the rows before it are read and skipped, which takes longer than a request may. Narrow the filter (a time range, a module) instead of paging on',
    '第 {1} 页太靠后：要先读过并跳过前面的行，耗时超过请求允许的时间。请缩小筛选范围（时间范围、模块），不要继续往后翻页'
  ],
  // app/middleware/utf8_body.go
  [
    'the request body is not valid UTF-8: send it encoded as UTF-8 (a Chinese text sent from a GBK console arrives as garbage)',
    '请求体不是合法的 UTF-8：请用 UTF-8 编码发送（从 GBK 控制台发送的中文会变成乱码）'
  ],
  // app/query/code.go
  ['Internal server error', '服务器内部错误'],
  ['Error occurred while binding the request body to the struct', '解析请求体失败'],
  ['Invalid parameters', '参数无效'],
  ['Database error', '数据库错误'],
  ['Resource already exists', '资源已存在'],
  [
    'The operation did not finish within its time limit and was stopped. It is bounded by its own system parameter (for example http.list_query_seconds, forecast.pipeline_timeout_seconds or forecast.preview_budget_seconds) and by http.gateway_timeout_seconds, the time the gateway in front of the platform waits. Narrow the request (a shorter time range, fewer modules) or try again',
    '操作没有在时间上限内完成，已停止。它受自己的系统参数限制（例如 http.list_query_seconds、forecast.pipeline_timeout_seconds 或 forecast.preview_budget_seconds），以及 http.gateway_timeout_seconds（平台前面网关的等待时间）。请缩小请求范围（更短的时间范围、更少的模块）或稍后重试'
  ],
  ['Record not found', '记录不存在'],
  ['Route not found', '接口不存在'],
  ['Authentication required', '需要先登录'],
  ['Invalid username or password', '用户名或密码错误'],
  ['OTP verification is enabled, code is required', '账号开启了动态口令（OTP），请输入验证码'],
  ['Invalid OTP code', '动态口令不正确'],
  ['Token generation failed', '生成令牌失败'],
  ['User not found', '用户不存在'],
  ['OTP is not enabled for this account', '该账号没有开启动态口令'],
  ['Captcha verification is required', '需要先完成验证码校验'],
  ['Invalid or expired refresh token', '刷新令牌无效或已过期'],
  ['Refresh token reuse detected; session revoked', '检测到刷新令牌被重复使用，会话已吊销'],
  ['This account has been disabled', '该账号已被禁用'],
  ['You cannot disable your own account', '不能禁用自己的账号'],
  ['Authorization header is required', '缺少 Authorization 请求头'],
  ['Authorization header format must be Bearer {token}', 'Authorization 请求头格式应为 Bearer {token}'],
  ['Invalid or expired token', '令牌无效或已过期'],
  ['This account has logged in elsewhere, current session is invalid', '该账号已在别处登录，当前会话失效'],
  ['Unauthorized: no user found in context', '未授权：请求里没有用户信息'],
  ['Access control engine not initialized', '权限控制引擎尚未初始化'],
  ['Authorization check failed', '权限检查失败'],
  ['This account is already signed in elsewhere on this client', '该账号已在本客户端的别处登录'],
  // app/query/response.go
  ['internal server error', '服务器内部错误'],
  // app/server/api/handle_algorithm.go
  [
    'the stored values do not fit the new parameters (send params too): %w',
    '已保存的参数值与新的参数定义不匹配（请同时提交 params）：{1}'
  ],
  ['cannot enable %s: %w', '不能启用 {1}：{2}'],
  // app/server/api/handle_algorithm_center.go
  ['algorithm must be an algorithm of the catalog', 'algorithm 必须是目录里的算法'],
  // app/server/api/handle_algorithm_custom.go
  [
    'give a formula, or a built-in algorithm to derive the new one from (base)',
    '请给出公式，或指定用来派生新算法的内置算法（base）'
  ],
  ['the algorithm %q already exists', '算法 {1} 已存在'],
  ['a built-in algorithm cannot be deleted; disable it instead', '内置算法不能删除，请改为禁用'],
  ['disable the algorithm before deleting it', '请先禁用算法再删除'],
  [
    'only a formula algorithm has a formula; a built-in algorithm is changed through its parameters',
    '只有公式算法有公式；内置算法通过参数调整'
  ],
  ['horizon must be at most 500', 'horizon 最多 500'],
  // app/server/api/handle_assistant.go
  ['there is no question', '没有问题内容'],
  ['hours must be a whole number between 1 and %d', 'hours 必须是 1 到 {1} 之间的整数'],
  ['format is markdown or json', 'format 只能是 markdown 或 json'],
  ['a language model with this name already exists', '同名的语言模型已存在'],
  ['the language model chosen for the skill does not exist', '为技能选择的语言模型不存在'],
  ['a skill with this command already exists', '使用这个命令的技能已存在'],
  ['a built-in skill cannot be deleted: switch it off instead', '内置技能不能删除，请改为禁用'],
  ['clusters are not set up', '集群功能尚未配置'],
  ['invalid change id', '变更 ID 无效'],
  ['async tasks are not set up', '后台任务功能尚未配置'],
  // app/server/api/handle_assistant_advice.go
  ['the periodic advice is not switched on', '周期性建议没有开启'],
  ['the job engine is not available in this process', '当前进程里没有任务引擎'],
  // app/server/api/handle_assistant_async.go
  ['async tasks are for a signed-in user only', '后台任务只对已登录用户开放'],
  ['the task does not exist', '任务不存在'],
  // app/server/api/handle_assistant_audit.go
  ['the audit is not set up', '审计功能尚未配置'],
  ['status is success or failed', 'status 只能是 success 或 failed'],
  // app/server/api/handle_assistant_conversation.go
  ['at most 200 conversations at a time', '一次最多 200 个对话'],
  // app/server/api/handle_assistant_mail.go
  [
    'mailing needs a signed-in user: a developer credential has no address',
    '发送邮件需要已登录用户：开发者凭据没有邮箱地址'
  ],
  ['the answer to mail is empty or too large', '要发送的回答为空或过大'],
  ['your account has no e-mail address: set one in your profile', '你的账号没有邮箱地址：请在个人中心填写'],
  // app/server/api/handle_assistant_task.go
  ['task not found', '任务不存在'],
  // app/server/api/handle_auth.go
  ['this account is managed by the directory: change the password there', '该账号由目录服务管理：请到目录里修改密码'],
  ['OTP bound successfully', '动态口令绑定成功'],
  ['OTP unbound successfully', '动态口令解绑成功'],
  // app/server/api/handle_batch.go
  ['action and 1 to 500 ids are required', '需要 action 和 1 到 500 个 ID'],
  ['action must be enable, disable or delete', 'action 只能是 enable、disable 或 delete'],
  ['the module was registered by itself and cannot be switched on yet: %s', '该模块是自动注册的，暂时还不能启用：{1}'],
  ['kind and 1 to 5000 ids are required', '需要 kind 和 1 到 5000 个 ID'],
  ['records of kind %q cannot be deleted in a batch', '类型为 {1} 的记录不能批量删除'],
  // app/server/api/handle_cluster.go
  ['the data source does not exist', '数据源不存在'],
  ['invalid cluster id', '集群 ID 无效'],
  ['no cluster is registered on the platform', '平台上还没有登记集群'],
  ['the batch is bigger than the platform takes', '上报批次超过平台允许的大小'],
  // app/server/api/handle_cost.go
  ['id is not a number', 'id 不是数字'],
  ['window_days is between 1 and %s', 'window_days 取值在 1 到 {1} 之间'],
  // app/server/api/handle_datasource.go
  ['name is required', '名称必填'],
  ['unsupported type %q', '不支持的类型 {1}'],
  ['basic auth requires username and password', 'Basic 认证需要用户名和密码'],
  ['bearer auth requires a token', 'Bearer 认证需要令牌'],
  ['unsupported auth_type %q', '不支持的认证方式 {1}'],
  ['timeout_seconds must be between 1 and %d', 'timeout_seconds 必须在 1 到 {1} 之间'],
  ['max_concurrency must be at least 1', 'max_concurrency 至少为 1'],
  // app/server/api/handle_diagnostics.go
  ['the request statistics are not running in this process', '当前进程没有运行请求统计'],
  // app/server/api/handle_fallback.go
  ['unknown reason %q', '未知的原因 {1}'],
  ['kind must be %s or %s', 'kind 只能是 {1} 或 {2}'],
  // app/server/api/handle_forecast.go
  ['unsupported mode %q', '不支持的运行模式 {1}'],
  [
    'mode %q is disabled: an administrator must set %s=true after verifying it in the target cluster',
    '模式 {1} 未开放：管理员需要在目标集群验证后把 {2} 设为 true'
  ],
  ['the module to copy from does not exist', '要复制的来源模块不存在'],
  ['at most %d modules at a time', '一次最多 {1} 个模块'],
  ['cluster %q is not registered: add it on the clusters page first', '集群 {1} 没有登记：请先在集群页面添加'],
  ['predict_algorithm %q is not an algorithm of the platform', 'predict_algorithm {1} 不是平台里的算法'],
  ['weekdays must be a bit mask between 0 and 127', 'weekdays 必须是 0 到 127 之间的位掩码'],
  [
    "metric %q is not a metric of the module (add it to the module's metrics first) and is not %s",
    '指标 {1} 不是该模块的指标（请先把它添加到模块指标里），也不是 {2}'
  ],
  ['kind must be a metric kind such as cpu or memory', 'kind 必须是指标类型，例如 cpu 或 memory'],
  // app/server/api/handle_forecast_metrics.go
  ['step must be a number of seconds', 'step 必须是秒数'],
  ['max_points must be at least 2', 'max_points 至少为 2'],
  // app/server/api/handle_inventory.go
  ['the report is bigger than the platform takes', '上报内容超过平台允许的大小'],
  // app/server/api/handle_job.go
  ['ids are required', '需要提供 ID'],
  // app/server/api/handle_ldap.go
  ['group_role_mappings: role %q does not exist', 'group_role_mappings：角色 {1} 不存在'],
  ['timeout_seconds must be between 1 and 120', 'timeout_seconds 必须在 1 到 120 之间'],
  ['default role %q does not exist or is disabled', '默认角色 {1} 不存在或已禁用'],
  ['the directory check failed, LDAP was not enabled: %w', '目录检查失败，LDAP 没有启用：{1}'],
  ['save the LDAP settings first', '请先保存 LDAP 设置'],
  // app/server/api/handle_metric_mapping.go
  [
    'the metric template %d is used by %d module metric(s): remove it from those modules first',
    '指标模板 {1} 正被 {2} 个模块指标使用：请先从这些模块里移除'
  ],
  ['unsupported metric type %q: use %q or %q', '不支持的指标类型 {1}：请用 {2} 或 {3}'],
  [
    'the metric %q is a %s metric: it cannot be in a %s metric template',
    '指标 {1} 是 {2} 类指标，不能放进 {3} 类指标模板'
  ],
  // app/server/api/handle_module_data.go
  ['metric mapping %d does not exist', '指标映射 {1} 不存在'],
  ['mapping %q measures %s and cannot be used for a %s source', '映射 {1} 采集的是 {2}，不能用于 {3} 指标'],
  [
    'the module samples every %ds, finer than the %ds step of the query %q: use a coarser module step or a finer query step',
    '模块采样间隔 {1} 秒，细于查询 {3} 的步长 {2} 秒：请加大模块步长或改用更细的查询步长'
  ],
  [
    'the module step (%ds) is not a whole multiple of the %ds step of the query %q',
    '模块步长（{1} 秒）不是查询 {3} 步长（{2} 秒）的整数倍'
  ],
  [
    'a metric mapping named %q already exists on that datasource: rename the source or pick the mapping',
    '该数据源上已有名为 {1} 的指标映射：请给指标改名，或直接选用那个映射'
  ],
  ['give either mapping_id or custom, not both', 'mapping_id 和 custom 只能给一个'],
  ['a metric mapping is required: pick one or write a PromQL', '必须有指标映射：选择一个或编写 PromQL'],
  ["metric must be the key of one of the module's metric sources", 'metric 必须是模块某个指标来源的键'],
  ['from must be before to', '开始时间必须早于结束时间'],
  ['since_hours must be a whole number between 1 and %d', 'since_hours 必须是 1 到 {1} 之间的整数'],
  // app/server/api/handle_module_steps.go
  ['background tasks are not set up', '后台任务功能尚未配置'],
  [
    'background tasks are for a signed-in user only: use the synchronous endpoint',
    '后台任务只对已登录用户开放：请使用同步接口'
  ],
  ['step %q cannot be run in the background', '步骤 {1} 不能在后台运行'],
  ['the backtest needs a metric', '回测需要指定指标'],
  // app/server/api/handle_nodepool.go
  ['a node pool of that name already exists', '同名节点池已存在'],
  // app/server/api/handle_notify.go
  ['notification id is required', '需要通知 ID'],
  ['between 1 and 500 notification ids, or all=true, are required', '需要 1 到 500 个通知 ID，或 all=true'],
  // app/server/api/handle_preset.go
  ['datasource does not exist', '数据源不存在'],
  // app/server/api/handle_recommendation_mode.go
  [
    'the module is not in the recommendation mode, so it has no result to evaluate now',
    '模块不在推荐模式，现在没有可评估的结果'
  ],
  // app/server/api/handle_role.go
  ['the role was renamed, but the LDAP parameters still name %q: %w', '角色已改名，但 LDAP 参数里仍写着 {1}：{2}'],
  [
    'role %q is given to new LDAP accounts by %s: change the system parameter first',
    '角色 {1} 正由 {2} 分配给新的 LDAP 账号：请先修改该系统参数'
  ],
  // app/server/api/handle_runtime.go
  [
    'module %q belongs to another cluster than the one this operator is for',
    '模块 {1} 属于另一个集群，不归当前 Operator 管'
  ],
  ['module is required', '需要指定模块'],
  ['unknown result %q', '未知的执行结果 {1}'],
  ['replica counts must not be negative', '副本数不能为负数'],
  ['namespace and workload are required', '需要命名空间和工作负载'],
  [', on the node pool %s', '，节点池 {1}'],
  // app/server/api/handle_snapshot.go
  ['unknown state %q', '未知的状态 {1}'],
  // app/server/api/handle_stats_stream.go
  ['database is unavailable', '数据库不可用'],
  ['topics must name at least one known statistics topic', 'topics 至少要包含一个已知的统计主题'],
  // app/server/api/handle_sys_config.go
  ['config not found', '参数不存在'],
  ['config_value is required', '参数值必填'],
  ['LDAP is not configured', 'LDAP 尚未配置'],
  ['Config updated successfully', '参数保存成功'],
  // app/server/api/handle_task.go
  ['invalid cron expression: %w', 'Cron 表达式无效：{1}'],
  ['initial retry delay cannot exceed maximum retry delay', '首次重试间隔不能大于最大重试间隔'],
  // app/server/api/handle_training.go
  ['invalid id', 'ID 无效'],
  // app/server/api/handle_user.go
  ['a contact needs both a type and a value', '联系方式需要同时填写类型和值'],
  ['a contact type is at most 32 characters and a value at most 190', '联系方式类型最多 32 个字符，值最多 190 个字符'],
  ['OTP Reset Successful', '动态口令重置成功'],
  // app/server/api/login_guard.go
  ['username is required', '请填写用户名'],
  // app/utils/jwt.go
  ['invalid token', '令牌无效'],
  ['invalid login ticket', '登录票据无效'],
  // app/utils/token.go
  ['secure random source failed: %v', '安全随机数生成失败：{1}'],
  // assistant/config.go
  ['the API URL must be an http or https URL, for example %s', '接口地址必须是 http 或 https URL，例如 {1}'],
  ['the API URL must not carry user info, a query or a fragment', '接口地址不能带用户信息、查询参数或片段'],
  ['assistant.enabled is true or false', 'assistant.enabled 只能是 true 或 false'],
  ['the name is required and at most %d characters', '名称必填，最多 {1} 个字符'],
  ['the provider %q is not supported: the OpenAI-compatible protocol is', '不支持供应商 {1}：目前支持 OpenAI 兼容协议'],
  ['the model is required and at most %d characters', '模型必填，最多 {1} 个字符'],
  ['the description is at most %d characters', '说明最多 {1} 个字符'],
  ['the default connection must be enabled', '默认连接必须处于启用状态'],
  ['the API URL is too long', '接口地址过长'],
  ['%s must be between %d and %d', '{1} 必须在 {2} 到 {3} 之间'],
  ['max_tokens is empty or between %d and %d', 'max_tokens 留空或在 {1} 到 {2} 之间'],
  ['context_length is empty or between %d and %d', 'context_length 留空或在 {1} 到 {2} 之间'],
  ['temperature is empty or between 0 and %g', 'temperature 留空或在 0 到 {1} 之间'],
  ['the custom parameters are at most %d characters', '自定义参数最多 {1} 个字符'],
  [
    'the custom parameters must be a JSON object, for example {"top_p": 0.9}',
    '自定义参数必须是 JSON 对象，例如 {"top_p": 0.9}'
  ],
  ['the custom parameter %q is set by the assistant itself', '自定义参数 {1} 由助手自行设置'],
  ['could not store the key: %w', '无法保存密钥：{1}'],
  ['the API key is required', 'API 密钥必填'],
  ['at most %d custom headers', '自定义请求头最多 {1} 个'],
  ['the header name %q is not valid', '请求头名称 {1} 无效'],
  ['the header %q is given twice', '请求头 {1} 重复'],
  ['the header %q has no stored value: enter it', '请求头 {1} 没有已保存的值：请重新填写'],
  ['the value of the header %q is not valid', '请求头 {1} 的值无效'],
  ['could not store the headers: %w', '无法保存请求头：{1}'],
  // assistant/llm.go
  ['the language model answered nothing', '语言模型没有返回内容'],
  [
    'the language model refused the key (%d): check the key of the connection',
    '语言模型拒绝了密钥（{1}）：请检查该连接的密钥'
  ],
  [
    'the language model service does not know the endpoint or the model (404): check the endpoint and the model of the connection',
    '语言模型服务找不到接口或模型（404）：请检查连接的接口地址和模型名'
  ],
  [
    'the language model service is limiting requests (429): try again in a moment',
    '语言模型服务正在限流（429）：请稍后再试'
  ],
  ['the language model service answered %d: %s', '语言模型服务返回 {1}：{2}'],
  ['the language model did not answer in time', '语言模型超时未回答'],
  ['could not reach the language model service: %s', '无法连接语言模型服务：{1}'],
  // assistant/moduletools.go
  ['the state of the module could not be read: %w', '无法读取模块状态：{1}'],
  // assistant/registry.go
  ['no module is named %q: call list_modules for the names', '没有名为 {1} 的模块：用 list_modules 查看模块名'],
  // assistant/service.go
  ['the assistant is answering other questions: try again in a moment', '助手正在回答其他问题：请稍后再试'],
  ['the conversation is longer than %d messages: start a new one', '对话超过 {1} 条消息：请新建一个对话'],
  [
    'message %d has the role %q: only user and assistant messages are accepted',
    '第 {1} 条消息的角色是 {2}：只接受 user 和 assistant 消息'
  ],
  ['message %d is empty', '第 {1} 条消息为空'],
  ['message %d is longer than %d characters', '第 {1} 条消息超过 {2} 个字符'],
  ["the last message must be the user's question", '最后一条消息必须是用户的提问'],
  ['the assistant is not initialised', '助手尚未初始化'],
  ['the language model went on asking for data after it was told to answer', '语言模型在被要求回答后仍继续索要数据'],
  ['there is no tool named %q', '没有名为 {1} 的工具'],
  // assistant/skills.go
  [
    'the command is 2 to 32 characters: lower-case letters, digits, - and _, starting with a letter',
    '命令为 2 到 32 个字符：小写字母、数字、- 和 _，以字母开头'
  ],
  ['/%s is a command of the assistant itself', '/{1} 是助手自带的命令'],
  ['the title is at most 100 characters', '标题最多 100 个字符'],
  ['the prompt is required', '提示词必填'],
  ['the prompt is at most %d characters', '提示词最多 {1} 个字符'],
  ['the argument is none, required or optional', '参数方式只能是 none、required 或 optional'],
  ['the argument hint is at most 50 characters', '参数提示最多 50 个字符'],
  // assistant/stream.go
  ['the service does not stream', '该服务不支持流式输出'],
  // assistant/tasks.go
  ['the schedule %q is not valid: %w', '执行计划 {1} 无效：{2}'],
  ['the schedule %q never fires', '执行计划 {1} 永远不会触发'],
  [
    'the schedule %q runs more often than once an hour: a task runs at most once an hour',
    '执行计划 {1} 的频率高于每小时一次：任务最多每小时运行一次'
  ],
  ['the name is required and at most 100 characters', '名称必填，最多 100 个字符'],
  ['the language is zh or en', '语言只能是 zh 或 en'],
  ['at most %d recipients', '收件人最多 {1} 个'],
  ['the language model chosen for the task does not exist', '为任务选择的语言模型不存在'],
  ['a user may have %d scheduled tasks: delete one first', '每个用户最多 {1} 个定时任务：请先删除一个'],
  ['the e-mail channel is not available in this process', '当前进程没有邮件通道'],
  [
    'the user has no e-mail address: they must set one in the user center first, then ask again',
    '该用户没有邮箱地址：需要先在个人中心填写，然后再试'
  ],
  [
    'the user has no task with this id: call list_scheduled_tasks',
    '该用户没有这个 ID 的任务：用 list_scheduled_tasks 查看'
  ],
  // assistant/textproto.go
  ['the language model went on writing plans after it was told to answer', '语言模型在被要求回答后仍继续编写执行计划'],
  // assistant/toolmode.go
  ['the tool mode %q is not one of auto, native, text, router', '工具模式 {1} 不在 auto、native、text、router 之内'],
  // assistant/tools.go
  ['the arguments are not valid JSON for this tool: %w', '工具参数不是合法的 JSON：{1}'],
  ['no module is named %s: call list_modules for the names', '没有名为 {1} 的模块：用 list_modules 查看模块名'],
  // backtest/backtest.go
  ['horizon must be positive', 'horizon 必须为正数'],
  [
    'insufficient history: %s needs %d training steps before every shared origin, origin %d has %d',
    '历史不足：{1} 在每个共同起点前需要 {2} 个训练步，起点 {3} 只有 {4} 个'
  ],
  [
    'insufficient history: need %d training and %d test steps, have %d',
    '历史不足：需要 {1} 个训练步和 {2} 个测试步，只有 {3} 个'
  ],
  ['%s at cutoff %d: %w', '{1} 在截止点 {2}：{3}'],
  [
    'the %.0f%% line covers only %.1f%% of the actuals (at least %.0f%% needed)',
    '{1}% 分位线只覆盖了 {2}% 的实际值（至少需要 {3}%）'
  ],
  [
    'pinball loss %.4f at %.0f%% does not beat baseline %.4f by %.1f%%',
    '{2}% 分位的 pinball 损失 {1} 没有比基线 {3} 好 {4}%'
  ],
  ['peak underestimation %.4f is worse than baseline %.4f', '峰值低估 {1} 差于基线 {2}'],
  [
    'the %.0f%% line covers %.1f%% and its pinball loss %.4f beats baseline %.4f',
    '{1}% 分位线覆盖 {2}%，pinball 损失 {3} 优于基线 {4}'
  ],
  ['candidate skipped: %s', '候选算法被跳过：{1}'],
  ['baseline skipped: %s', '基线算法被跳过：{1}'],
  ['only %d evaluated points, policy needs %d', '评估点只有 {1} 个，策略要求 {2} 个'],
  [
    'not comparable: candidate scored %d points over %d cutoffs, baseline %d over %d',
    '无法比较：候选算法在 {2} 个截止点上评了 {1} 个点，基线在 {4} 个截止点上评了 {3} 个点'
  ],
  ['WAPE %.4f does not beat baseline %.4f by %.1f%%', 'WAPE {1} 没有比基线 {2} 好 {3}%'],
  [
    'underestimate-weighted error %.4f is worse than baseline %.4f (WAPE %.4f does beat %.4f, but it runs low)',
    '低估加权误差 {1} 差于基线 {2}（WAPE {3} 虽优于 {4}，但预测偏低）'
  ],
  [
    'WAPE %.4f beats baseline %.4f without worse peak underestimation or underestimate-weighted error',
    'WAPE {1} 优于基线 {2}，且峰值低估和低估加权误差都没有变差'
  ],
  // clustersvc/changes.go
  ['the reason %q of the %s says %s', '{2} 的原因 {1} 说明：{3}'],
  ['the event %s of %s says: %s', '{2} 的事件 {1} 说明：{3}'],
  [
    'the Pod was on the node when the node changed; nothing in its reasons or events names the node',
    '节点变化时该 Pod 在这个节点上；它的原因和事件里都没有提到节点'
  ],
  [
    'the Pod is owned by the StatefulSet %s, whose replicas were lowered from %s to %s',
    '该 Pod 属于 StatefulSet {1}，其副本数从 {2} 降到 {3}'
  ],
  [
    'the Pod belongs to the workload %s, whose replicas were lowered from %s to %s (which of its Pods goes is not tracked)',
    '该 Pod 属于工作负载 {1}，其副本数从 {2} 降到 {3}（不跟踪具体删掉哪个 Pod）'
  ],
  [
    'the HPA %s targets this workload and decided on %s replicas, which is what the replicas became',
    'HPA {1} 指向该工作负载并决定为 {2} 个副本，副本数随之变为该值'
  ],
  [
    'the HPA %s targets this workload; it decided on %s and the replicas became %s',
    'HPA {1} 指向该工作负载；它决定 {2} 个，副本数变为 {3}'
  ],
  ['no data source to ask the usage of', '没有可查询用量的数据源'],
  ['workload %s/%s (the target of the HPA)', '工作负载 {1}/{2}（HPA 的目标）'],
  ['Prometheus has no figure for it', 'Prometheus 没有这一项的数据'],
  // clustersvc/clustersvc.go
  ['the cluster is not registered on the platform', '该集群没有在平台上登记'],
  ['the credential is not bound to this cluster', '凭据没有绑定到该集群'],
  ['the cluster is switched off on the platform', '该集群在平台上已禁用'],
  ['invalid cluster setting', '集群参数无效'],
  ['the cluster still has modules', '该集群还有模块'],
  ['switch off module %s: %w', '禁用模块 {1} 失败：{2}'],
  // clustersvc/register.go
  [
    'Registered by itself from the label %s: complete its parameters, then switch it on.',
    '根据标签 {1} 自动注册：请补全参数后启用。'
  ],
  ['no free module name was found for it', '没有找到可用的模块名'],
  // collector/fetch.go
  ['permanent query error', '查询出现无法重试的错误'],
  // collector/render.go
  ['template variable %q has no value', '模板变量 {1} 没有值'],
  ['invalid range %q', '时间范围 {1} 无效'],
  ['invalid value for %q', '{1} 的值无效'],
  [
    'mapping %q is pod level and cannot be collected for a workload target',
    '映射 {1} 是 Pod 级别的，不能用于工作负载目标采集'
  ],
  // collector/shape.go
  ['the step must be positive', '步长必须为正数'],
  // dao/rdb/datasource.go
  ['datasource still has metric mappings', '数据源下还有指标映射'],
  ['name already exists', '名称已存在'],
  // dao/rdb/forecast_module.go
  ['disable the module before deleting it', '请先禁用模块再删除'],
  ['another module already manages this workload', '已有另一个模块管理这个工作负载'],
  // dao/rdb/job.go
  ['job is no longer owned by this worker', '任务已不归当前执行进程所有'],
  // dao/rdb/prediction_partition.go
  ['make the forecast partition %s: %w', '创建预测分区 {1} 失败：{2}'],
  // dao/rdb/refresh_token_session.go
  ['invalid refresh token', '刷新令牌无效'],
  ['refresh token reuse detected', '检测到刷新令牌被重复使用'],
  // dao/rdb/secret_key.go
  ['invalid developer credential', '开发者凭据无效'],
  ['invalid access secret hash', '访问密钥哈希无效'],
  ['access secret is required', '访问密钥（Secret）必填'],
  ['access_key is required', 'access_key 必填'],
  ['server permission_ids are required when server access is enabled', '开启服务访问时需要 permission_ids'],
  ['one or more server permissions are invalid or disabled', '有服务权限无效或已禁用'],
  ['secret key name is required', '密钥名称必填'],
  ['unsupported secret key type', '不支持的密钥类型'],
  // dao/rdb/snapshot.go
  ['the current recommendation', '当前生效的推荐'],
  [
    'replicas, resources or algorithm changed (marked when the history was introduced)',
    '副本数、资源或算法发生变化（引入历史记录时标记）'
  ],
  ['shown only and not acted on', '仅展示，不执行'],
  ['keeps the original replicas', '保持原副本数'],
  ['mode, not auto', '模式不是自动'],
  ['module is in bypass', '模块处于旁路'],
  ['auto mode is switched off', '自动模式未开放'],
  // dao/rdb/sys_config.go
  ['invalid boolean config %s=%q', '布尔参数无效 {1}={2}'],
  // decision/ahead.go
  ['configured Pod ready time', '配置的 Pod 就绪时间'],
  [', cut to the forecast horizon', '，截到预测周期'],
  // decision/decision.go
  ['period name is required', '时间段名称必填'],
  ['period values must not be negative', '时间段的值不能为负数'],
  ['period must set at least one of cpu, memory or replicas', '时间段至少要设置 CPU、内存或副本数中的一项'],
  ['replica_mode of a period must be fixed, min or max', '时间段的 replica_mode 只能是 fixed、min 或 max'],
  ['a period that is a floor or a cap of the replicas needs the replicas', '作为副本下限或上限的时间段需要填写副本数'],
  ['absolute period needs a start before its end', '一次性时间段的开始时间必须早于结束时间'],
  ['weekly period needs at least one weekday', '按周重复的时间段至少要选一天'],
  ['start and end must be different minutes of the day (0-1439)', '开始和结束必须是一天中不同的分钟（0-1439）'],
  [' (conflicts with %q at equal priority; resolved by name)', '（与同优先级的 {1} 冲突，按名称决定）'],
  [' (overrides %q by priority)', '（按优先级覆盖 {1}）'],
  ['module fallback%s', '模块配置的默认值{1}'],
  ['no usable prediction and no fallback: the original value is kept%s', '没有可用预测，也没有降级默认值：保持原值{1}'],
  // decision/delay.go
  [
    '%d of %d scale-ups the load needed were Ready before it did (%d were not needed)',
    '负载需要的 {2} 次扩容里有 {1} 次在需要之前就绪（另有 {3} 次不需要）'
  ],
  ['no scale-up was late', '没有扩容迟到'],
  ['too few scale-ups were judged', '参与评判的扩容太少'],
  ['%d scale-ups were late; the %s of how late', '{1} 次扩容迟到；迟到时间的 {2}'],
  [
    '%d of %d scale-ups were asked for by the load measured now because the forecast was behind it',
    '{2} 次扩容里有 {1} 次是因为预测落后、按现在实测负载发起的'
  ],
  [
    'how far the forecast of the algorithm in use fell short of the peak of the load, %s of its evaluated runs',
    '在用算法的预测比负载峰值低多少，取其评估运行的 {1}'
  ],
  [
    'the forecasts reach %.0fs ahead, the lead is %.0fs: a forecast that ends before the lead cannot see the load the replicas are for',
    '预测向前覆盖 {1} 秒，提前量 {2} 秒：在提前量之前就结束的预测看不到副本要应对的负载'
  ],
  [
    'the age a stored decision may have plus the poll of the operator: the time a decision can wait before it is acted on',
    '存档决策允许的时效加上 Operator 的轮询间隔：一个决策在被执行前可能等待的时间'
  ],
  // decision/solver.go
  [
    'P50 of requests per second / replicas, scaled to the capacity reserve coefficient, over the moments the Pods were busy',
    'Pod 忙碌时段内每秒请求数 ÷ 副本数的 P50，按容量保留系数换算'
  ],
  [
    'P50 of rps / replicas x target %.2g / saturation over %d busy samples',
    '{2} 个忙碌采样里 rps ÷ 副本数 × 目标 {1} ÷ 饱和度的 P50'
  ],
  // decision/triggers.go
  ['fixed by the administrator', '由管理员固定'],
  ['no trigger changed the count', '没有触发策略改变数量'],
  ['a set fired as well: a scale-down never acts against it', '设定类策略也触发了：缩容不与它相悖'],
  ['blocked by a protection: %s', '被保护条件阻止：{1}'],
  // forecast/builders.go
  ['endpoint must start with http:// or https://', 'endpoint 必须以 http:// 或 https:// 开头'],
  [
    'service_quantile must be 0 (the mean) or between 0.01 and 0.99, got %v',
    'service_quantile 必须是 0（均值）或 0.01 到 0.99 之间，当前为 {1}'
  ],
  [
    'protocol %s cannot be fine-tuned; use the finetune protocol or set finetune_interval_hours to 0',
    '协议 {1} 不支持微调；请使用 finetune 协议或把 finetune_interval_hours 设为 0'
  ],
  [
    'alpha and span are two ways to give the same smoothing; set only one',
    'alpha 和 span 是同一种平滑的两种给法，只能设置一个'
  ],
  [
    'bucket_minutes must be a divisor of 1440 (a day) between 1 and 720',
    'bucket_minutes 必须是 1 到 720 之间且能整除 1440（一天）的数'
  ],
  ['multiplicative seasonality needs season_length_steps of at least 2', '乘性季节要求 season_length_steps 至少为 2'],
  // forecast/combination.go
  ['a combination needs at least 2 members', '组合预测至少需要 2 个成员'],
  ['mode must be inverse_error or median', 'mode 只能是 inverse_error 或 median'],
  ['error_windows must not be negative', 'error_windows 不能为负'],
  [
    'under_weight, sharpness and recent_steps must not be negative, and trim_ratio is 0 (none) or at least 1',
    'under_weight、sharpness、recent_steps 不能为负，trim_ratio 为 0（不剔除）或至少为 1'
  ],
  ['members must name 2 to 6 algorithms, got %d', 'members 需要列出 2 到 6 个算法，当前 {1} 个'],
  ['a combination cannot be a member of itself', '组合预测不能把自己作为成员'],
  ['member %q is named twice', '成员 {1} 重复'],
  ['member %q cannot be used with its default parameters: %v', '成员 {1} 无法用默认参数运行：{2}'],
  // forecast/conformal.go
  ['conformal needs a base model', '保形校准需要一个基础模型'],
  [
    'quantile_level must be in (0.5, 1), or 0 for the point forecast',
    'quantile_level 必须在 (0.5, 1) 内，或为 0 表示点预测'
  ],
  ['calibration_windows must not be negative', 'calibration_windows 不能为负'],
  ['calibration window at %d: %w', '第 {1} 个校准窗口：{2}'],
  // forecast/conformal_params.go
  [
    'quantile_level must be 0 (the point forecast) or above 0.5, got %v',
    'quantile_level 必须为 0（点预测）或大于 0.5，当前为 {1}'
  ],
  // forecast/custom.go
  [
    'the id must be 3-40 characters: lowercase letters, digits and underscores, starting with a letter',
    'ID 必须为 3 到 40 个字符：小写字母、数字和下划线，以字母开头'
  ],
  ['%q is the id of a built-in algorithm', '{1} 是内置算法的 ID'],
  ['%q is not a built-in algorithm a variant can be derived from', '{1} 不是可以派生变体的内置算法'],
  ['%q has no parameters, so a variant of it would be the same algorithm', '{1} 没有参数，它的变体就是同一个算法'],
  // forecast/damped_trend.go
  ['alpha must be in (0, 1]', 'alpha 必须在 (0, 1] 内'],
  ['window_steps must be at least 3', 'window_steps 至少为 3'],
  ['damping must be in (0, 1]', 'damping 必须在 (0, 1] 内'],
  ['down_share must be in [0, 1]', 'down_share 必须在 [0, 1] 内'],
  ['cap_ratio must be at least 1', 'cap_ratio 至少为 1'],
  // forecast/features.go
  ['covariate %q has %d values, the target has %d', '协变量 {1} 有 {2} 个值，目标序列有 {3} 个'],
  ['covariate %q contains NaN/Inf', '协变量 {1} 含有 NaN/Inf'],
  ['lags must be at least 1', 'lags 至少为 1'],
  ['normal matrix is not positive definite; increase l2_lambda', '正规方程矩阵非正定，请加大 l2_lambda'],
  // forecast/forest.go
  ['n_estimators must be at least 1', 'n_estimators 至少为 1'],
  ['max_depth must be at least 1', 'max_depth 至少为 1'],
  ['min_samples_leaf must be at least 1', 'min_samples_leaf 至少为 1'],
  ['feature_ratio must be in (0, 1]', 'feature_ratio 必须在 (0, 1] 内'],
  ['sample_ratio must be in (0, 1]', 'sample_ratio 必须在 (0, 1] 内'],
  // forecast/formula.go
  [
    'the formula is too expensive: it did more than %d operations in one forecast',
    '公式计算量过大：一次预测超过 {1} 次运算'
  ],
  ['variable %q has no value', '变量 {1} 没有值'],
  ['the series %q is not available for this forecast', '本次预测没有序列 {1} 可用'],
  ['division by zero', '除数为零'],
  ['modulo by zero', '取模的除数为零'],
  ['%s gave a value that is not finite', '{1} 得到了非有限值'],
  ['the window must be a whole number of steps of at least 1', '窗口必须是至少为 1 的整数步'],
  ['the series is empty', '序列为空'],
  ['the span must be at least 1', '跨度至少为 1'],
  ['the percentile must be between 0 and 100', '百分位必须在 0 到 100 之间'],
  ['the lag must be a whole number between 0 and %d', '滞后必须是 0 到 {1} 之间的整数'],
  ['the distance must be a whole number between 1 and %d', '间隔必须是 1 到 {1} 之间的整数'],
  ['the season must be a whole number of steps between 1 and %d', '周期必须是 1 到 {1} 之间的整数步'],
  ['the step ahead must be a whole number of at least 1', '向前步数必须是至少为 1 的整数'],
  ['the square root of a negative number', '对负数开平方'],
  ['the logarithm of a number that is not positive', '对非正数取对数'],
  ['the lower bound is above the upper bound', '下界大于上界'],
  ['position %d: %q is not a number', '位置 {1}：{2} 不是数字'],
  ['position %d: unexpected character %q', '位置 {1}：意外的字符 {2}'],
  ['the formula is too long: at most %d terms', '公式过长：最多 {1} 项'],
  ['the formula is empty', '公式为空'],
  ['the formula is longer than %d characters', '公式超过 {1} 个字符'],
  [
    'parameter %q is a string: a formula only reads numbers and booleans',
    '参数 {1} 是字符串：公式只能读取数值和布尔值'
  ],
  ['parameter %q has the name of a variable of the formula', '参数 {1} 与公式的变量同名'],
  ['parameter %q has the name of a function of the formula', '参数 {1} 与公式的函数同名'],
  [
    'parameter %q starts with c_, which is for the series of other sources',
    '参数 {1} 以 c_ 开头，该前缀用于其他来源的序列'
  ],
  ['min_samples must be between 1 and 100000', 'min_samples 必须在 1 到 100000 之间'],
  ['formula: position %d: unexpected %q after the end of the formula', '公式：位置 {1}：公式结束后出现多余的 {2}'],
  [
    'formula: the result is a series: reduce it with a function such as last(x)',
    '公式：结果是一个序列，请用 last(x) 之类的函数归约'
  ],
  ['parameter %q has no value', '参数 {1} 没有值'],
  ['parameter %q has a value of type %T', '参数 {1} 的值类型为 {2}'],
  [
    'the formula reads %s, but the source %q has no history on the grid of this forecast',
    '公式读取了 {1}，但来源 {2} 在本次预测的时间网格上没有历史'
  ],
  // forecast/gbdt.go
  ['learning_rate must be in (0, 1]', 'learning_rate 必须在 (0, 1] 内'],
  ['direct_anchors must be at least 2', 'direct_anchors 至少为 2'],
  ['alpha must be in (0, 1) for the quantile objective', '分位数目标下 alpha 必须在 (0, 1) 内'],
  ['gbdt produced NaN', 'gbdt 产生了 NaN'],
  // forecast/holtwinters.go
  ['%s must be in [0, 1]', '{1} 必须在 [0, 1] 内'],
  ['season_length_steps must not be negative', 'season_length_steps 不能为负'],
  ['damping_phi must be in [0, 1]', 'damping_phi 必须在 [0, 1] 内'],
  [
    'multiplicative seasonality needs strictly positive history, found %v; use additive seasonality for a series that reaches zero',
    '乘性季节要求历史严格为正，实际出现 {1}；会到 0 的序列请用加性季节'
  ],
  // forecast/knn.go
  ['window must be at least 2', 'window 至少为 2'],
  ['k must be at least 1', 'k 至少为 1'],
  ['normalize must be relative or none', 'normalize 只能是 relative 或 none'],
  ['time_tolerance_minutes must be between 0 and 720', 'time_tolerance_minutes 必须在 0 到 720 之间'],
  // forecast/model.go
  ['insufficient history', '历史不足'],
  ['step must be positive', '步长必须为正数'],
  ['history contains NaN/Inf; fill or trim gaps first', '历史含有 NaN/Inf，请先补齐或裁掉缺口'],
  ['model produced a non-finite forecast', '模型给出了非有限的预测值'],
  ['season_length_steps must be at least 2', 'season_length_steps 至少为 2'],
  // forecast/modelservice.go
  ['model service %s: %d %.200s', '模型服务 {1}：{2} {3}'],
  ['model service %s: unreadable answer: %w', '模型服务 {1}：应答无法解析：{2}'],
  ['model service: expected one forecast, got %d', '模型服务：应返回一条预测，实际 {1} 条'],
  ['model service: unknown protocol %q', '模型服务：未知协议 {1}'],
  ['model service: no %g quantile in the answer', '模型服务：应答里没有 {1} 分位数'],
  ['model service: asked for %d steps, got %d', '模型服务：请求 {1} 步，返回 {2} 步'],
  ['model service: step %d is not a finite number', '模型服务：第 {1} 步不是有限数值'],
  ['model service: protocol %q cannot be fine-tuned', '模型服务：协议 {1} 不支持微调'],
  // forecast/mstl.go
  ['daily_season_steps must be at least 2', 'daily_season_steps 至少为 2'],
  [
    'weekly_season_steps must be 0 or longer than daily_season_steps',
    'weekly_season_steps 必须为 0 或大于 daily_season_steps'
  ],
  // forecast/peak_envelope.go
  ['envelope_window_steps must be at least 2', 'envelope_window_steps 至少为 2'],
  ['fit_steps must not be negative', 'fit_steps 不能为负'],
  ['safety_margin must not be negative', 'safety_margin 不能为负'],
  // forecast/percentile.go
  ['percentile must be in (0, 100]', 'percentile 必须在 (0, 100] 内'],
  ['half_life_hours must not be negative', 'half_life_hours 不能为负'],
  // forecast/regime.go
  ['a regime reset needs a base model', '突变重置需要一个基础模型'],
  ['change_threshold must be positive', 'change_threshold 必须为正数'],
  ['change_min_shift must not be negative', 'change_min_shift 不能为负'],
  // forecast/registry.go
  ['unknown algorithm %q', '未知算法 {1}'],
  ['algorithm %q takes its parameter schema from the setting that uses it', '算法 {1} 的参数定义来自使用它的配置'],
  ['unknown parameter %q for %s', '{2} 没有参数 {1}'],
  [
    'parameter name %q must be a lowercase identifier (letters, digits and underscore, starting with a letter)',
    '参数名 {1} 必须是小写标识符（字母、数字和下划线，以字母开头）'
  ],
  ['parameter %q is declared twice', '参数 {1} 重复声明'],
  [
    'parameter %q has type %q: it must be int, float, bool or string',
    '参数 {1} 的类型是 {2}：只能是 int、float、bool 或 string'
  ],
  ['parameter %q is a string and needs its allowed values (enum)', '字符串参数 {1} 需要列出允许的取值（enum）'],
  ['parameter %q has a minimum above its maximum', '参数 {1} 的最小值大于最大值'],
  ['parameter %q needs a default value or must be required', '参数 {1} 需要默认值，或者设为必填'],
  ['the default of %w', '默认值：{1}'],
  [
    'parameter %q needs a description: it is what the help mark of the form shows',
    '参数 {1} 需要说明：表单的问号提示显示的就是它'
  ],
  ['parameter %q must be a boolean', '参数 {1} 必须是布尔值'],
  ['parameter %q must be a string', '参数 {1} 必须是字符串'],
  ['parameter %q must be one of %v', '参数 {1} 必须是 {2} 之一'],
  ['parameter %q must be a number', '参数 {1} 必须是数值'],
  ['parameter %q must be finite', '参数 {1} 必须是有限数值'],
  ['parameter %q must be an integer', '参数 {1} 必须是整数'],
  ['parameter %q must be at least %v', '参数 {1} 不能小于 {2}'],
  ['parameter %q must be at most %v', '参数 {1} 不能大于 {2}'],
  ['parameter %q has unsupported type %q', '参数 {1} 的类型不受支持：{2}'],
  // forecast/ridge.go
  ['l2_lambda must not be negative', 'l2_lambda 不能为负'],
  // forecast/seasonal_profile.go
  ['half_life_days must not be negative', 'half_life_days 不能为负'],
  ['min_samples_per_bucket must be at least 1', 'min_samples_per_bucket 至少为 1'],
  ['utc_offset_minutes must be between -720 and 840', 'utc_offset_minutes 必须在 -720 到 840 之间'],
  // forecast/shortterm.go
  ["the correction was not finite; the forecast is the algorithm's own", '修正值不是有限数值，预测保持算法自身结果'],
  ['not enough history to forecast the recent steps', '历史不足，无法对最近几步做预测'],
  ['the recent steps could not be forecast', '最近几步无法预测'],
  ['the load is where the long-period forecast has it', '负载与长周期预测一致'],
  [
    'the load rose above what the long-period forecast had for it: the rise is added and fades',
    '负载高出长周期预测：把高出部分加到预测上并逐渐衰减'
  ],
  ['the load fell below the long-period forecast: followed part of the way', '负载低于长周期预测：部分跟随下降'],
  // forecast/theta.go
  ['alpha must be in [0, 1]', 'alpha 必须在 [0, 1] 内'],
  // forecastsvc/advice.go
  [
    'the analysis of the resource dashboard, read from Prometheus now: the P50, P95 and P99 of the use over the recommendation period against the Requests and Limits of one Pod (from Kubernetes when the Operator reports, else estimated), the recommended Requests, Limits and replicas, and the verdict and confidence the engine gives. Nothing is forecast and nothing is changed.',
    '资源大盘的分析，此刻从 Prometheus 读取：推荐周期内用量的 P50、P95、P99，对照单个 Pod 的 Requests 和 Limits（Operator 上报时取自 Kubernetes，否则为估算），推荐的 Requests、Limits 和副本数，以及引擎给出的结论和可信度。不做预测，也不做任何改动。'
  ],
  // forecastsvc/analysis.go
  [
    'the quantiles of the use the platform stored for each module over the window, against the Pod request recorded on the module and the recommendation of the platform; nothing was read from the cluster, only modules that are set up are analysed, and no money is counted',
    '平台为每个模块存档的窗口内用量分位数，对照模块记录的 Pod 申请量和平台的推荐；没有从集群读取任何内容，只分析已配置的模块，不计费用'
  ],
  // forecastsvc/backtest.go
  ['cutoffs must be at most %d', 'cutoffs 最多 {1}'],
  // forecastsvc/catalog.go
  ['metric %s is not exported', '指标 {1} 没有对外导出'],
  // forecastsvc/cluster.go
  ['the data source %d does not exist', '数据源 {1} 不存在'],
  [
    'the metric is not declared: create it in Metric Templates as a cluster metric (kind %s) on this data source',
    '指标未声明：请在该数据源的指标模板里把它建为集群指标（类型 {1}）'
  ],
  [
    'No data source is chosen for the cluster. Create the cluster and node metrics in "Metric Templates" (the cluster.* and node.* presets) on a data source, or set the system parameter cluster.datasource_id.',
    '还没有为集群选择数据源。请在某个数据源的“指标模板”里创建集群和节点指标（cluster.* 和 node.* 预置），或设置系统参数 cluster.datasource_id。'
  ],
  ['the data source %s cannot be asked: %v', '无法查询数据源 {1}：{2}'],
  // forecastsvc/collect.go
  ['from must not be after to', '开始时间不能晚于结束时间'],
  ['window exceeds %d steps; request a shorter range', '时间窗口超过 {1} 步，请缩短范围'],
  // forecastsvc/compare.go
  ['the window holds more than %d steps; choose a shorter range', '时间窗口超过 {1} 步，请选择更短的范围'],
  ['Pod CPU request %dm', '单 Pod CPU Requests 为 {1}m'],
  ['Pod memory request %d bytes', 'Pod 内存 Requests {1} 字节'],
  [
    'ceil(forecast x headroom %.2f / (%s x target utilization %.0f%%)), kept within the module replica bounds',
    '⌈预测值 × 余量系数 {1} ÷（{2} × 目标利用率 {3}%）⌉，并限制在模块的副本上下限内'
  ],
  // forecastsvc/cost.go
  ['the cluster could not be read', '无法读取集群'],
  ['the level is not one of aggressive, balanced, conservative', '级别只能是 aggressive、balanced、conservative'],
  [
    'no data source is chosen for the cost: pick one on the page, or set the system parameter cost.datasource_id',
    '还没有为成本选择数据源：请在页面上选择，或设置系统参数 cost.datasource_id'
  ],
  ['the demo data source has no cluster to read', '演示数据源没有可读取的集群'],
  // forecastsvc/custom.go
  ['the parameter schema of %s is not valid: %w', '{1} 的参数定义无效：{2}'],
  ['custom algorithm %s: %w', '自定义算法 {1}：{2}'],
  // forecastsvc/effect.go
  ['unknown part of the effect report', '效果报告里没有这一部分'],
  ['no recommendation of the window asked for a replica count', '窗口内没有任何推荐要求过副本数'],
  ['too few replica requests had a measured load to compare with', '有实测负载可对照的副本请求太少'],
  ['the sources of the module could not be read: %s', '无法读取模块的指标来源：{1}'],
  [
    'the load cannot be turned into replicas: no workload-level CPU, memory or request-rate series with a per-Pod request or capacity',
    '负载无法换算成副本数：缺少工作负载级的 CPU、内存或请求量序列及单 Pod Requests 或容量'
  ],
  [
    'the module has no ready-replicas series, so what ran cannot be measured',
    '模块没有就绪副本序列，无法统计实际运行量'
  ],
  ['the ready-replicas series has no samples yet', '就绪副本序列还没有样本'],
  ['the ready-replicas series could not be read: %s', '无法读取就绪副本序列：{1}'],
  [
    'too few measured moments (or too little of the window) to read the Pod-hours and the SLO',
    '实测时刻太少（或覆盖窗口太少），无法统计 Pod 小时和 SLO'
  ],
  // forecastsvc/inputs.go
  ['insufficient or low quality history', '历史不足或质量太差'],
  ['; observed %.1fh, the run is %.1fh from %s', '；已存数据跨度 {1} 小时，连续的一段 {2} 小时，从 {3} 起'],
  ['%s, the gap before it is %d steps (fill limit %d)', '{1}，它前面有 {2} 步的缺口（最大补缺步数 {3}）'],
  ['no collected history for %s', '{1} 没有已采集的历史'],
  ['%s has no samples in the training window', '{1} 在训练窗口内没有样本'],
  ['%s misses %d of %d steps of the training window', '{1} 缺少训练窗口 {3} 步中的 {2} 步'],
  ['%s has no recent sample', '{1} 没有近期样本'],
  // forecastsvc/modulereport.go
  ['the detail of the newest recommendation cannot be read: %s', '无法读取最新推荐的详情：{1}'],
  // forecastsvc/oplive.go
  ['mapping %q is pod level and cannot be read for a workload', '映射 {1} 是 Pod 级别的，不能按工作负载读取'],
  [
    ' (the query answers a series for each Pod or container: wrap it in sum(...) for all the replicas together, or in avg(...) / max(...) for one Pod, and say in the module which of the two the query returns)',
    '（查询按每个 Pod 或容器返回一条序列：表示全部副本合计时用 sum(...) 包起来，表示单个 Pod 时用 avg(...) / max(...)，并在模块里说明查询返回的是哪一种）'
  ],
  [
    'the template is named for the limits but its query reads resource_requests',
    '模板按 Limits 命名，但查询读取的是 resource_requests'
  ],
  [
    'the template is named for the requests but its query reads resource_limits',
    '模板按 Requests 命名，但查询读取的是 resource_limits'
  ],
  [
    ' (the query still has the Grafana variable %s: Prometheus does not know it, so nothing matches; write the value or remove the matcher, and use {{namespace}} and {{workload}} for the module)',
    '（查询里还留着 Grafana 变量 {1}：Prometheus 不认识它，匹配不到任何数据；请填具体值或删掉该匹配条件，模块相关的用 {{namespace}} 和 {{workload}}）'
  ],
  // forecastsvc/opresources.go
  ['the Pod template sets none for it', 'Pod 模板没有设置该项'],
  ['the operator has not reported this workload', 'Operator 还没有上报这个工作负载'],
  ['the operator did not find the workload in the cluster', 'Operator 在集群里找不到这个工作负载'],
  ['the operator could not read the workload: %s', 'Operator 读取这个工作负载失败：{1}'],
  [
    'the report of the operator has no Pod template for this workload (an older operator does not send it)',
    'Operator 的上报里没有这个工作负载的 Pod 模板（旧版本的 Operator 不上报）'
  ],
  ['the last report of the operator is %s old, older than %s', 'Operator 最近一次上报是 {1} 前的，已超过 {2}'],
  ['no source gave this figure', '没有来源给出这个数'],
  [
    'the module has no %s metric and the operator reports no Pod template: add the metric to the display metrics of the module (metric template kind %s)',
    '模块没有 {1} 指标，Operator 也没有上报 Pod 模板：请把该指标加到模块的展示指标里（指标模板类型 {2}）'
  ],
  [
    "the metric is of the whole workload: the module needs a replicas metric to give one Pod's figure",
    '该指标是整个工作负载的值：模块需要副本数指标才能算出单个 Pod 的值'
  ],
  ['Prometheus has no data for it in the last hour', 'Prometheus 最近一小时没有它的数据'],
  // forecastsvc/overprovision.go
  ['the window is not one of 15m, 30m, 1h, 1d, 7d, 15d, 30d', '时间窗口只能是 15m、30m、1h、1d、7d、15d、30d'],
  [
    'the quantiles of the use the platform stored for each module over the window, against the Pod request recorded on the module; the suggestion is a formula of the measured use, no forecast takes part, nothing was read from the cluster, only modules that are set up are analysed, and no money is counted',
    '平台为每个模块存档的窗口内用量分位数，对照模块记录的 Pod 申请量；建议值是对实测用量套公式得出的，不使用预测，没有从集群读取任何内容，只分析已配置的模块，不计费用'
  ],
  // forecastsvc/predict.go
  ['stored history is stale', '已存历史过旧'],
  ['params is not a JSON object: %w', 'params 不是 JSON 对象：{1}'],
  ['reused: the same inputs as the run of %s', '沿用：输入与 {1} 的运行相同'],
  [
    'the prediction of the module is switched off: the fixed default configuration applies',
    '模块的预测已禁用：使用固定的默认配置'
  ],
  ['prediction mode none: the fixed default configuration applies', '预测模式为 none：使用固定的默认配置'],
  [
    'prediction mode fixed: %s decides for the module, whatever its score; the enabled algorithms still forecast and are scored beside it, and are never followed',
    '预测模式为 fixed：由 {1} 决定该模块（不看评分）；其他已启用算法仍然预测和评分以供比较，但不被采用'
  ],
  [
    'prediction mode dynamic: every enabled algorithm forecasts and they are followed by their scores',
    '预测模式为 dynamic：所有已启用算法都预测，按评分采用'
  ],
  // forecastsvc/preview.go
  ['invalid change', '变更内容无效'],
  ['the preview is too long', '预览时间过长'],
  [
    'The need is the replicas the measured load asked for in each window with no safety margin and the saved replica bounds; it is replayed history, not a promise about the future.',
    '“需要量”是实测负载在每个窗口要求的副本数（不加安全余量、按已保存的副本上下限）；这是对历史的回放，不是对未来的承诺。'
  ],
  [
    'Each window is forecast only from the data before it. The platform decision after the forecast (cooldowns, steps, the look-ahead, protections) is not replayed.',
    '每个窗口只用它之前的数据预测。预测之后的平台决策（冷却、步长、提前量、保护措施）不做回放。'
  ],
  [
    'A model service answers from its pretrained model in a preview: it is not fine-tuned and no fine-tuned copy is used.',
    '预览时模型服务使用预训练模型回答：不做微调，也不使用微调后的副本。'
  ],
  [
    '%d of %d windows were left out because one of the settings could not forecast them or their load is incomplete.',
    '{2} 个窗口中有 {1} 个被排除：某个设置无法预测它们，或它们的负载不完整。'
  ],
  // forecastsvc/promstats.go
  ['Prometheus has no data for it in the window', 'Prometheus 在该时间窗口没有它的数据'],
  [
    'the query answers %d series: the mapping has to sum them to one (sum(...))%s',
    '查询返回了 {1} 条序列：映射需要用 sum(...) 合成一条{2}'
  ],
  [
    'not answered within the time limit of the request: the figures that came are shown. Ask again for a shorter window, or raise http.list_query_seconds',
    '没有在请求时间上限内得到应答：显示已返回的数据。请缩短时间窗口后重试，或调大 http.list_query_seconds'
  ],
  // forecastsvc/query.go
  ['invalid metric query', '指标查询无效'],
  // forecastsvc/querytest.go
  ['datasource %q is disabled', '数据源 {1} 已禁用'],
  ['a test runs over at most 7 days', '一次测试最多覆盖 7 天'],
  // forecastsvc/recommend.go
  ['module is in observe mode and produces no recommendations', '模块处于仅观察模式，不生成推荐'],
  ['not eligible: never backtested', '不具备资格：从未做过回测'],
  ['not eligible: %s', '不具备资格：{1}'],
  [
    'not eligible: parameters or version changed since the promoting backtest',
    '不具备资格：晋升时回测之后参数或版本发生了变化'
  ],
  ['prediction horizon has already passed', '预测周期已经过去'],
  ['recommendation mode calculation: %s', '推荐模式计算：{1}'],
  // forecastsvc/replicas.go
  ['a metric source is missing', '缺少一个指标来源'],
  // forecastsvc/requirements.go
  [
    'needs %d steps of %ds, the history range or training window holds %d: extend lookback_hours to at least %d (and window_steps to at least %d) or sample more coarsely',
    '需要 {1} 个步长为 {2} 秒的点，历史范围或训练窗口只有 {3} 个：请把 lookback_hours 扩到至少 {4}（window_steps 至少 {5}），或加大采样步长'
  ],
  // forecastsvc/resourcespec.go
  ['taken at once: %s overrides the spec', '立即生效：{1} 覆盖规格'],
  // forecastsvc/ruledecision.go
  ['pruning the results: %s', '清理结果时：{1}'],
  // forecastsvc/score.go
  ['nothing to score', '没有可评分的内容'],
  // forecastsvc/service.go
  ['not configured for this step', '这一步尚未配置'],
  ['the prediction of the module is off', '模块的预测已禁用'],
  ['datasource of mapping %q: %w', '映射 {1} 的数据源：{2}'],
  // forecastsvc/stepfail.go
  ['the time period strategy', '时间周期策略'],
  ['the metric trigger strategy', '指标触发策略'],
  ['the fixed replicas strategy', '固定副本数策略'],
  ['the recommendation mode', '推荐模式'],
  ['the forecast mode', '预测模式'],
  [
    'the module is not in the forecast mode (%s), so no algorithm runs on it; the results it already has stay readable',
    '模块不在预测模式（{1}），没有算法为它运行；已有结果仍可查看'
  ],
  ['; the last cycle could not read it: %s', '；最近一个周期无法读取：{1}'],
  // forecastsvc/tracking.go
  [
    'lagging: its forecasts of the last %d steps missed the actual values by %.0f%% (limit %.0f%%), %s them',
    '落后：最近 {1} 步的预测与实际值相差 {2}%（上限 {3}%），预测{4}实际值'
  ],
  // forecastsvc/triggers.go
  ['%s of %s over %d minutes is %.4g %s %.4g', '{2} 最近 {3} 分钟的 {1} 为 {4}，满足 {5} {6}'],
  ['%s of %s over %d minutes is %.4g, not %s %.4g', '{2} 最近 {3} 分钟的 {1} 为 {4}，未满足 {5} {6}'],
  // forecastsvc/tuning.go
  ['fine-tune not started: %s', '微调没有开始：{1}'],
  ['fine-tune failed: %s', '微调失败：{1}'],
  [
    'fine-tuned (%s, %d steps, learning rate %g, batch %d, context %d) on %d points in %.0f s',
    '已微调（{1}，{2} 步，学习率 {3}，批大小 {4}，上下文 {5}），使用 {6} 个点，耗时 {7} 秒'
  ],
  // inventory/inventory.go
  ['the report is not valid', '上报内容无效'],
  // inventorysvc/inventorysvc.go
  ['the report is older than the snapshots are kept', '上报内容早于快照保留期'],
  // job/cron.go
  ['@every duration must be at least 1ms', '@every 的时长至少为 1ms'],
  ['cron expression must have 5, 6, or 7 fields', 'cron 表达式必须有 5、6 或 7 个字段'],
  ['empty millisecond field', '毫秒字段为空'],
  ['invalid millisecond step %q', '毫秒步长 {1} 无效'],
  ['millisecond step must be between 1 and 999', '毫秒步长必须在 1 到 999 之间'],
  ['invalid millisecond range %q', '毫秒范围 {1} 无效'],
  ['invalid millisecond value %q', '毫秒值 {1} 无效'],
  ['milliseconds must be between 0 and 999', '毫秒必须在 0 到 999 之间'],
  ['millisecond field has no values', '毫秒字段没有任何值'],
  // job/inline.go
  ['persist inline job: %w', '保存即时任务失败：{1}'],
  // job/tasks/aitask/chat.go
  ['the question of the task cannot be read', '无法读取任务的问题内容'],
  // job/tasks/aitask/diagnose.go
  ['the change to diagnose cannot be read', '无法读取要诊断的变更'],
  ['the facts of a change cannot be made here', '这里无法整理变更的事实'],
  ['read the change: %w', '读取变更失败：{1}'],
  // job/tasks/aitask/task.go
  ['invalid ai.run payload: %v', 'ai.run 任务内容无效：{1}'],
  // job/tasks/asyncrun/asyncrun.go
  [
    'there are already 5 tasks running or waiting: wait for one to finish or cancel one',
    '已有 5 个任务在运行或排队：请等一个结束或取消一个'
  ],
  ['the task is still queued or running', '任务仍在排队或运行'],
  ['the task cannot be changed in its state', '当前状态下不能修改任务'],
  ['the result of the task has expired: ask again', '任务结果已过期：请重新提问'],
  ['could not be queued', '无法排入队列'],
  // job/tasks/asyncrun/runner.go
  ['tried again at %s: %v', '{1} 再次尝试：{2}'],
  ['the task stopped on an internal error', '任务因内部错误停止'],
  ['invalid async.run payload: %v', 'async.run 任务内容无效：{1}'],
  ['no handler for this kind of task', '没有处理该类任务的程序'],
  [
    'the process that was running the task was lost, and the task was tried too many times',
    '执行任务的进程丢失，且任务重试次数过多'
  ],
  // job/tasks/forecasttask/task.go
  ['actual evaluation: %w', '实际评估：{1}'],
  // job/tasks/notifytask/impl.go
  ['invalid notify payload: %w', 'notify 任务内容无效：{1}'],
  ['notify payload missing channel or recipient', 'notify 任务缺少通道或收件人'],
  ['unknown notify channel %q', '未知的通知通道 {1}'],
  // job/tasks/steprun/steprun.go
  [
    'the step did not finish within %s (forecast.pipeline_timeout_seconds): %w',
    '步骤没有在 {1} 内完成（forecast.pipeline_timeout_seconds）：{2}'
  ],
  ['the step of the task cannot be read', '无法读取任务的步骤'],
  ['unknown step %q', '未知步骤 {1}'],
  ['the preview of the task cannot be read', '无法读取任务的预览内容'],
  // ldapauth/directory.go
  ['ldap: invalid credentials', 'LDAP：用户名或密码错误'],
  ['ldap: user not found', 'LDAP：用户不存在'],
  ['ldap: the user filter matches more than one entry', 'LDAP：用户过滤器匹配到多个条目'],
  ['url must be ldaps://host[:port] or ldap://host[:port]', 'url 必须是 ldaps://主机[:端口] 或 ldap://主机[:端口]'],
  [
    'ldap:// requires start_tls; otherwise use ldaps://. Passwords are never sent in clear text',
    'ldap:// 需要开启 start_tls，否则请用 ldaps://。密码绝不明文传输'
  ],
  ['url scheme must be ldaps or ldap', 'url 协议只能是 ldaps 或 ldap'],
  [
    'user_filter must be a balanced LDAP filter containing %s exactly once, for example (&(objectClass=person)(uid=%s))',
    'user_filter 必须是括号匹配且恰好包含一个 {1} 的 LDAP 过滤器，例如 (&(objectClass=person)(uid={2}))'
  ],
  ['group_base_dn and group_filter must be set together', 'group_base_dn 和 group_filter 必须同时设置'],
  [
    'group_filter must be a balanced LDAP filter containing %s (user DN) or %u (login name)',
    'group_filter 必须是括号匹配且包含 {1}（用户 DN）或 {2}（登录名）的 LDAP 过滤器'
  ],
  ['bind_password is required with bind_dn', '设置了 bind_dn 时必须填写 bind_password'],
  ['ca_cert contains no valid PEM certificate', 'ca_cert 里没有有效的 PEM 证书'],
  ['start tls: %w', 'StartTLS 失败：{1}'],
  ['bind service account: %w', '服务账号绑定失败：{1}'],
  ['search user: %w', '搜索用户失败：{1}'],
  ['search groups: %w', '搜索用户组失败：{1}'],
  ['bind user: %w', '用户绑定失败：{1}'],
  ['search user base: %w', '搜索用户 Base DN 失败：{1}'],
  // ldapauth/service.go
  ['ldap login is not enabled', 'LDAP 登录未启用'],
  ['ldap: the user belongs to no group mapped to a role', 'LDAP：该用户不属于任何映射到角色的组'],
  ['ldap: the account is disabled in the directory', 'LDAP：账号在目录中已禁用'],
  ['ldap: the account was disabled by an administrator', 'LDAP：账号已被管理员禁用'],
  ['ldap: a local account with this name exists', 'LDAP：已存在同名的本地账号'],
  ['the stored bind password cannot be decrypted; enter it again', '已保存的 Bind 密码无法解密，请重新填写'],
  [
    '%w (groups found for %s: %q; group base DN %q, filter %q; %d groups mapped; default role %q)',
    '{1}（为 {2} 找到的组：{3}；组 Base DN {4}，过滤器 {5}；已映射 {6} 个组；默认角色 {7}）'
  ],
  ['directory unreachable, no account was changed: %w', '目录不可达，没有改动任何账号：{1}'],
  // ldapauth/store.go
  ['line %d: expected "directory group=role code"', '第 {1} 行：应写成“目录组=角色编码”'],
  ['line %d: the group is already mapped to this role', '第 {1} 行：该组已经映射到这个角色'],
  ['nothing to save', '没有需要保存的内容'],
  ['%s is not an LDAP parameter', '{1} 不是 LDAP 参数'],
  ['%s must be true or false', '{1} 只能是 true 或 false'],
  ['%s must be a whole number of seconds', '{1} 必须是整数秒'],
  ['%s needs the bind DN (%s) to be set first', '{1} 需要先设置 Bind DN（{2}）'],
  // modulecopy/modulecopy.go
  ['a module cannot be copied onto itself', '模块不能复制到自身'],
  [
    'the module is switched on: switch it off before copying parameters onto it',
    '模块处于启用状态：请先禁用再复制参数'
  ],
  ['no group of parameters was chosen', '没有选择任何参数组'],
  ['unknown group %q (the groups are %s)', '未知参数组 {1}（可选：{2}）'],
  ['the parameters of %q do not fit %q: %w', '{1} 的参数不适用于 {2}：{3}'],
  ['the module already has a source of that name', '模块已有同名的指标来源'],
  ['its metric template could not be read', '无法读取它的指标模板'],
  [
    'its query names a workload (no {{namespace}} or {{workload}}): write the source for this module',
    '它的查询写死了工作负载（没有 {{namespace}} 或 {{workload}}）：请为本模块单独编写来源'
  ],
  ['the module already has a period of that name', '模块已有同名的时间段'],
  // multimetric/multimetric.go
  ['no usable values', '没有可用的数值'],
  ['no values to reduce', '没有可归约的数值'],
  ['the current replica count is unknown', '当前副本数未知'],
  ['no source has a trigger threshold', '没有任何来源设置了触发阈值'],
  ['weighted pressure %.3g', '加权压力 {1}'],
  ['a source is over its threshold (ratio %.3g)', '有来源超过阈值（比值 {1}）'],
  // nodepool/pick.go
  ['no %s node pool is switched on', '没有启用的 {1} 节点池'],
  ['no node of the cluster carries the labels of a %s node pool', '集群里没有节点带 {1} 节点池的标签'],
  ['the module is %s: the node pool %q is of that type', '模块是 {1}：节点池 {2} 属于该类型'],
  [' and %d node(s) of the cluster carry its labels', '，集群里有 {1} 个节点带它的标签'],
  // notify/email/email.go
  ['the sender address %q is not valid', '发件人地址 {1} 无效'],
  [
    'the e-mail channel is not set up: the SMTP host (notify.email.host) is empty',
    '邮件通道未配置：SMTP 服务器（notify.email.host）为空'
  ],
  ['the SMTP port (notify.email.port) is not valid', 'SMTP 端口（notify.email.port）无效'],
  ['the sender address (notify.email.from) is not set', '没有设置发件人地址（notify.email.from）'],
  [
    'the security (notify.email.security) is starttls, tls or none',
    '加密方式（notify.email.security）只能是 starttls、tls 或 none'
  ],
  ['%q is not an e-mail address', '{1} 不是邮箱地址'],
  ['could not reach the SMTP server %s: %w', '无法连接 SMTP 服务器 {1}：{2}'],
  ['the SMTP server did not greet: %w', 'SMTP 服务器没有发送问候：{1}'],
  [
    'the SMTP server does not offer STARTTLS: set notify.email.security to none, or use a server that does',
    'SMTP 服务器不支持 STARTTLS：请把 notify.email.security 设为 none，或换用支持的服务器'
  ],
  ['STARTTLS failed: %w', 'STARTTLS 失败：{1}'],
  ['the SMTP server refused the sign-in: %w', 'SMTP 服务器拒绝登录：{1}'],
  ['the SMTP server refused the sender: %w', 'SMTP 服务器拒绝发件人：{1}'],
  ['the SMTP server refused the recipient %s: %w', 'SMTP 服务器拒绝收件人 {1}：{2}'],
  ['the SMTP server did not accept the message: %w', 'SMTP 服务器没有接收邮件：{1}'],
  // notify/engine.go
  ['notification channel is required', '必须指定通知通道'],
  ['notification recipient is required', '必须指定通知收件人'],
  ['duplicate alert within dedup window', '去重时间窗内的重复告警'],
  ['recipient in cooldown window', '收件人处于冷却时间内'],
  ['notification channel %q is not registered', '通知通道 {1} 未注册'],
  ['query unacked P0 notifications: %w', '查询未确认的 P0 通知失败：{1}'],
  ['query unacked P1 notifications: %w', '查询未确认的 P1 通知失败：{1}'],
  ['Alert not ACKed after %v. Original message: %s', '告警在 {1} 后仍未确认。原消息：{2}'],
  // notify/notify.go
  ['list recipients for channel %s: %w', '读取通道 {1} 的收件人失败：{2}'],
  // notify/template/template.go
  ['render title: %w', '渲染标题失败：{1}'],
  ['render body: %w', '渲染正文失败：{1}'],
  ['parse buttons: %w', '解析按钮失败：{1}'],
  ['buttons_json is not a valid JSON array: %w', 'buttons_json 不是合法的 JSON 数组：{1}'],
  ['button at index %d has empty label', '第 {1} 个按钮的文字为空'],
  [
    'button at index %d has invalid action_type %q (must be %s, %s, or %s)',
    '第 {1} 个按钮的 action_type {2} 无效（只能是 {3}、{4} 或 {5}）'
  ],
  // notify/voice/voice.go
  ['recipient phone number is required', '需要收件人电话号码'],
  ['Emergency alert: %s. Details: %s', '紧急告警：{1}。详情：{2}'],
  // notify/webhook/webhook.go
  ['webhook url recipient is required', '需要 Webhook 地址'],
  ['marshal webhook payload: %w', '生成 Webhook 内容失败：{1}'],
  ['execute webhook request: %w', '发送 Webhook 请求失败：{1}'],
  ['webhook responded with status: %d', 'Webhook 返回状态：{1}'],
  // operator/controller/applier.go
  ['unsupported kind %q', '不支持的类型 {1}'],
  ['list HorizontalPodAutoscalers: %w', '读取 HorizontalPodAutoscaler 列表失败：{1}'],
  ['list KEDA ScaledObjects: %w', '读取 KEDA ScaledObject 列表失败：{1}'],
  // operator/controller/cache.go
  ['the remembered decision is %s old, past the %s it may stand in', '记住的决策已有 {1}，超过可代用的 {2}'],
  ['%w; %s, and the %s hold is over', '{1}；{2}，且 {3} 保持时间已过'],
  // operator/controller/changes.go
  ['exit code %d %s', '退出码 {1} {2}'],
  ['the Pod is being deleted', 'Pod 正在删除'],
  ['the Pod is being deleted, grace period %ds', 'Pod 正在删除，宽限期 {1} 秒'],
  ['exit code %d', '退出码 {1}'],
  ['the last writer of spec.replicas', '最后修改 spec.replicas 的一方'],
  // operator/controller/decider.go
  ['the operator was not started with a platform url and credential', 'Operator 启动时没有指定平台地址和凭据'],
  ['invalid platform url %q', '平台地址无效 {1}'],
  ['unreadable platform response: %w', '平台应答无法解析：{1}'],
  ['platform error %d: %s', '平台错误 {1}：{2}'],
  ['platform returned a negative replica count', '平台返回了负的副本数'],
  // operator/controller/modules.go
  ['the module has no name, namespace or workload', '模块缺少名称、命名空间或工作负载'],
  ['max_replicas is %d: the module has no usable maximum', 'max_replicas 为 {1}：模块没有可用的上限'],
  ['min_replicas %d is above max_replicas %d', 'min_replicas {1} 大于 max_replicas {2}'],
  // operator/controller/outbox.go
  ['read the report spool: %w', '读取上报缓存失败：{1}'],
  // operator/controller/podspec.go
  ['left as it is', '保持原样'],
  ['Node Selector of %s: %s', '{1} 的节点选择器：{2}'],
  ['cannot copy the target', '无法复制目标对象'],
  ['write the Pod spec: %w', '写入 Pod 规格失败：{1}'],
  ['Pod spec written (%s)', 'Pod 规格已写入（{1}）'],
  // operator/controller/statefile.go
  ['read the state file: %w', '读取状态文件失败：{1}'],
  ['the state file %s is not readable: %w', '状态文件 {1} 无法读取：{2}'],
  // overprovision/replicas.go
  [', limit guard: P99 %s / (limit %s x %.0f%%) = %.2f', '，Limits 护栏：P99 {1} ÷（Limits {2} × {3}%）= {4}'],
  // promclient/client.go
  ['base_url must be an absolute http(s) URL', 'base_url 必须是完整的 http(s) 地址'],
  ['base_url scheme must be http or https', 'base_url 协议只能是 http 或 https'],
  ['base_url must not contain credentials; use auth_type instead', 'base_url 不能带账号密码；请使用认证方式配置'],
  ['base_url must not contain a query or fragment', 'base_url 不能带查询参数或片段'],
  ['username is required for basic auth', 'Basic 认证需要用户名'],
  ['bearer token is required for bearer auth', 'Bearer 认证需要令牌'],
  [
    'unexpected response to vector(1): endpoint is not a Prometheus-compatible query API',
    'vector(1) 的应答不符合预期：该地址不是 Prometheus 兼容的查询接口'
  ],
  ['query returned more than one series; aggregate it to a single series', '查询返回了多条序列，请聚合成一条'],
  ['unexpected result type %s for an instant query', '即时查询返回了意外的结果类型 {1}'],
  ['unexpected result type %s for a range query', '范围查询返回了意外的结果类型 {1}'],
  // promclient/datasource.go
  ['stored password cannot be decrypted; re-enter it', '已保存的密码无法解密，请重新填写'],
  ['stored bearer token cannot be decrypted; re-enter it', '已保存的 Bearer 令牌无法解密，请重新填写'],
  // resourcequery/resourcequery.go
  [
    'It fills a variable of the Grafana dashboard: write it as a label_values(...) of Grafana.',
    '它填充 Grafana 仪表盘的变量：按 Grafana 的 label_values(...) 写法填写。'
  ],
  ['It must give one series (sum it).', '结果必须是一条序列（用 sum 求和）。'],
  ['It must give one series for each %s, with that label.', '每个 {1} 返回一条序列，并带该标签。'],
  // resultcache/resultcache.go
  ['the answer is being worked out', '结果正在计算中'],
  ['resultcache: a key used for two kinds of answer', '结果缓存：同一个键被用于两种结果'],
  // store/rdb_store.go
  ['config validation failed: %w', '配置校验失败：{1}'],
  ['database initialization failed: %w', '数据库初始化失败：{1}'],
  ['connection pool configuration failed: %w', '连接池配置失败：{1}'],
  ['unsupported database type: %v', '不支持的数据库类型：{1}'],
  ['configure sqlite %s: %w', '配置 SQLite {1} 失败：{2}'],
  ['failed to get underlying database connection: %w', '获取数据库连接失败：{1}'],
  ['database ping test failed: %w', '数据库连通性测试失败：{1}'],
  ['database connection not initialized', '数据库连接尚未初始化'],
  ['failed to get database connection: %w', '获取数据库连接失败：{1}'],
  ['database host is required for %s', '{1} 需要数据库地址'],
  ['valid database port is required for %s', '{1} 需要有效的数据库端口'],
  ['database name is required for %s', '{1} 需要数据库名'],
  ['database username is required for %s', '{1} 需要数据库用户名'],
  ['database file path is required for SQLite', 'SQLite 需要数据库文件路径'],
  ['unsupported rdb type: %v', '不支持的数据库类型：{1}'],
  ['database not initialized', '数据库尚未初始化'],
  // utils/crypto.go
  ['KUBE_RES_FORESIGHT_SECRET_KEY must be at least 32 characters', 'KUBE_RES_FORESIGHT_SECRET_KEY 至少 32 个字符'],
  ['ciphertext too short', '密文过短'],
  ['decryption failed', '解密失败'],
  // sentences put together at run time
  ['at most %d columns can be ticked, %d are', '最多只能勾选 {1} 列，当前勾选了 {2} 个'],
  ['source %q: %w', '来源 {1}：{2}'],
  ['module_id is required', '需要指定 module_id'],
  ['score: %s', '评分：{1}'],
  ['collect: %s', '采集：{1}'],
  ['predict: %s', '预测：{1}'],
  ['backtest: %s', '回测：{1}'],
  ['evaluate: %s', '评估：{1}'],
  [
    'the key or the headers of the language model can no longer be read: save them again',
    '语言模型的密钥或请求头已无法读取：请重新保存'
  ],
  ['no new %s data: the newest sample is from %s, %s ago', '没有新的 {1} 数据：最新样本时间 {2}（{3}前）'],
  [
    'stored history is stale: no new %s data: the newest sample is from %s, %s ago',
    '已存历史过旧：没有新的 {1} 数据：最新样本时间 {2}（{3}前）'
  ],
  ['%d observations', '{1} 个观测值'],
  ['the Pod has no container %q, which the module names', 'Pod 里没有模块指定的容器 {1}'],
  [
    'the Pod has %d containers and the module names none: name the container on the module',
    'Pod 有 {1} 个容器而模块没有指定：请在模块里填写容器名'
  ],
  [
    'no decision mode is on: the forecast, the recommendation mode and the strategies are all off',
    '没有启用任何决策方式：预测模式、推荐模式和三种策略都未启用'
  ],
  [
    'the template has no container %q, which the module names: left as it is',
    '模板里没有模块指定的容器 {1}：资源保持原样'
  ],
  [
    'the template has %d containers and the module names none: left as it is',
    '模板有 {1} 个容器而模块没有指定：资源保持原样'
  ],
  [
    "rec_window_minutes must be 0 (the platform's period) or between 1 and %d",
    '计算周期（分钟）须为 0（跟随系统设置）或在 1 到 {1} 之间'
  ]
];
