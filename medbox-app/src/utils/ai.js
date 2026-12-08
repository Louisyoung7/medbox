/**
 * AI 洞察层纯函数（对应 medbox-spec/05 第 2 章；feat/mp-ai-insight）。
 *
 * <p>LLM 洞察层只消费本项目已有的结构化数据，输出自然语言洞察 / 假设 / 建议，**不落库、
 * 不自动执行**（05 FP-9/FP-10）。本文件只收敛"接口字段 ↔ 前端状态"的纯逻辑，便于单测，
 * 不涉及任何网络与平台 API。
 *
 * <p>错误码走 02 的 1.2 封闭集合（50310 AI 不可用 / 40001 参数 / 40301 权限）；详情见
 * `src/utils/error.js` 的 {@link CODE}。
 */

/** 分析维度枚举（05 第 2.2 章 `type`，`COMPREHENSIVE` 为默认综合维度）。 */
export const AI_TYPE = {
  ADHERENCE: 'ADHERENCE',
  ENV_CORRELATION: 'ENV_CORRELATION',
  TREND: 'TREND',
  MEDICATION_SAFETY: 'MEDICATION_SAFETY',
  COMPREHENSIVE: 'COMPREHENSIVE',
}

/**
 * 维度展示信息（标签 + 该维度消费哪些结构化数据，FP-1~4）。
 *
 * <p>`value` 即下发给 `/ai/insight` 的 `type`；`desc` 是给用户的"消费数据"说明，不构成结论。
 */
export const AI_TYPES = [
  { value: 'ADHERENCE', label: '漏服分析', desc: '服药记录 + 计划提醒 + 漏服告警' },
  { value: 'ENV_CORRELATION', label: '环境关联', desc: '温湿光遥测 + 对应时段服药记录' },
  { value: 'TREND', label: '趋势预警', desc: '历史服药 / 告警趋势外推' },
  { value: 'MEDICATION_SAFETY', label: '用药安全', desc: '监护人填写的药品说明（不联网）' },
  { value: 'COMPREHENSIVE', label: '综合洞察', desc: '以上全部维度（默认）' },
]

/** 周期洞察节奏（05 第 2.3 章 `DAILY` / `WEEKLY`）。 */
export const SCHEDULE_FREQUENCY = { DAILY: 'DAILY', WEEKLY: 'WEEKLY' }

/** 周期洞察节奏展示。 */
export const SCHEDULE_FREQUENCIES = [
  { value: 'DAILY', label: '每日' },
  { value: 'WEEKLY', label: '每周' },
]

/** 时间范围上限（天）：05 第 2.2 章 `range` 跨度 > 30 天由后端判 40001，前端封顶一致。 */
export const MAX_RANGE_DAYS = 30

/** 周期洞察缺 disclaimer 时的本地兜底（05 第 2.4 章：响应必带声明）。 */
export const AI_DISCLAIMER_FALLBACK = '本分析仅供参考，用药与设备调整请由监护人 / 医生决策。'

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * 本地时间区间 → ISO-8601 UTC 的 `range`（UI 选"近 N 天"预设，封顶 {@link MAX_RANGE_DAYS}）。
 *
 * <p>前端**不自行换算时区**：用本地 `Date` 构造区间端点，再由 `toISOString()` 转 UTC 下发，
 * 与 env/report 页同一口径（05 第 2.2 章 `range.from/to` 为 UTC）。
 *
 * @param {number} [rangeDays=7] 预设天数（1~30）
 * @param {Date} [now] 供单测注入"当前时间"
 * @returns {{from:string, to:string}} ISO-8601 UTC 区间端点
 */
export function buildInsightRange(rangeDays, now = new Date()) {
  const days = Math.min(Math.max(1, Number(rangeDays) || 7), MAX_RANGE_DAYS)
  const to = now
  const from = new Date(to.getTime() - days * DAY_MS)
  return { from: from.toISOString(), to: to.toISOString() }
}

/**
 * 组装洞察请求体（05 第 2.2 章 `{elderId, type, range, deviceId}`）。
 *
 * @param {Object} params
 * @param {string} params.elderId 目标老人（必填）
 * @param {string} [params.type] 维度，缺省 `COMPREHENSIVE`
 * @param {number} [params.rangeDays=7] 时间范围预设天数（封顶 30）
 * @param {string} [params.deviceId] 设备维度（可选）
 * @param {Date} [params.now] 供单测注入
 * @returns {Object} 下发 body
 * @throws {Error} elderId 缺失
 */
export function buildInsightPayload({ elderId, type, rangeDays, deviceId, now } = {}) {
  if (!elderId) {
    throw new Error('elderId 不能为空')
  }
  const payload = {
    elderId,
    type: type || AI_TYPE.COMPREHENSIVE,
    range: buildInsightRange(rangeDays, now),
  }
  if (deviceId) {
    payload.deviceId = deviceId
  }
  return payload
}

/**
 * 流式渲染初始状态（content 增量累积，done 帧收尾 citations/disclaimer）。
 * @returns {{content:string, citations:Array, disclaimer:string, done:boolean}}
 */
export function initialState() {
  return { content: '', citations: [], disclaimer: '', done: false }
}

/**
 * 流式帧 reducer（纯函数，H5/App 双端共用，可单测）。
 *
 * <p>增量帧 `{type:'delta',content}` 追加文本；结束帧 `{type:'done',citations,disclaimer}`
 * 落定引用与声明并置 `done`；其余帧原样返回。
 *
 * @param {{content:string,citations:Array,disclaimer:string,done:boolean}} state
 * @param {Object} [frame] 可能为 null（流异常时）
 * @returns {Object} 新状态（不可变）
 */
export function applyInsightFrame(state, frame) {
  const s = state || initialState()
  if (!frame) {
    return s
  }
  if (frame.type === 'delta') {
    return { ...s, content: s.content + (frame.content || '') }
  }
  if (frame.type === 'done') {
    return {
      ...s,
      citations: Array.isArray(frame.citations) ? frame.citations : s.citations,
      disclaimer: frame.disclaimer || s.disclaimer,
      done: true,
    }
  }
  return s
}

/**
 * 容错解析洞察响应（05 第 2.2 章 `data` 形状）。
 *
 * <p>后端 `non_null` 会省略空字段，**不能**用 `data.content === undefined` 判异常；缺字段做兜底。
 *
 * @param {Object} [data] 统一响应的 `data`
 * @returns {{elderId:string, type:string, range:?Object, content:string, citations:Array, disclaimer:string}}
 */
export function parseInsight(data) {
  const d = data || {}
  return {
    elderId: typeof d.elderId === 'string' ? d.elderId : '',
    type: typeof d.type === 'string' ? d.type : '',
    range: d.range && typeof d.range === 'object' ? d.range : null,
    content: typeof d.content === 'string' ? d.content : '',
    citations: Array.isArray(d.citations) ? d.citations : [],
    disclaimer: typeof d.disclaimer === 'string' ? d.disclaimer : '',
  }
}

/**
 * 容错解析 WS `AI_INSIGHT` 帧的 payload（04 第 3 章 / 05 第 2.3 章）。
 *
 * <p>周期洞察由后端定时生成后直接推送，**不落库**；前端只展示，不提供采纳/落库动作。
 * 缺 `disclaimer` 时补本地兜底文案，缺 `content` 视为空帧（调用方不弹窗）。
 *
 * @param {Object} [payload] `{ insightId, elderId, type, content, citations, disclaimer }`
 * @returns {{insightId:string, elderId:string, type:string, content:string, citations:Array, disclaimer:string}}
 */
export function parseAiInsightPayload(payload) {
  const p = payload || {}
  return {
    insightId: typeof p.insightId === 'string' ? p.insightId : '',
    elderId: typeof p.elderId === 'string' ? p.elderId : '',
    type: typeof p.type === 'string' ? p.type : '',
    content: typeof p.content === 'string' ? p.content : '',
    citations: Array.isArray(p.citations) ? p.citations : [],
    disclaimer: typeof p.disclaimer === 'string' && p.disclaimer ? p.disclaimer : AI_DISCLAIMER_FALLBACK,
  }
}

/**
 * 是否"AI 未开通"（05 第 2.4 章：未配置 / Key 无效 → 50310）。
 * @param {*} err 捕获的异常（多为 {@link ApiError}）
 * @returns {boolean}
 */
export function isNoKeyError(err) {
  return !!(err && err.code === 50310)
}

/**
 * 洞察类错误的用户可读文案（按 02 的 1.2 封闭集合细分，不臆造新码）。
 *
 * @param {*} [err] 捕获的异常
 * @returns {string}
 */
export function aiErrorMessage(err) {
  if (!err) {
    return '生成失败，请稍后重试'
  }
  if (err.code === 50310) {
    return 'AI 助手暂未开通，请联系监护人配置'
  }
  if (err.code === 40301) {
    return '无权查看该老人的洞察'
  }
  if (err.code === 40001) {
    return '请求参数有误，请调整分析维度或时间范围'
  }
  return err.message || '生成失败，请稍后重试'
}

/**
 * LLM provider 预设（05 第 2.1 章 `provider`；`openai-compatible` 为示例值）。
 *
 * <p>仅"兼容 OpenAI 协议"一种为主，预留常见托管形态；真实可选集以后端 `llm_config` 为准，
 * 这里提供下拉默认值即可，不臆造未文档化的 provider。
 */
export const AI_PROVIDERS = [
  { value: 'openai-compatible', label: 'OpenAI 兼容（Chat Completions）' },
  { value: 'deepseek-compatible', label: 'DeepSeek 兼容' },
  { value: 'qwen-compatible', label: '通义千问兼容' },
]

/** 配置相关错误码与洞察复用同一封闭集合（02 的 1.2）。 */

/**
 * 配置表单校验（纯前端，无网络往返）。
 *
 * @param {Object} form `{ provider, apiKey, model, baseUrl, enabled }`
 * @param {{requireApiKey?:boolean}} [opts] `requireApiKey=false` 时（已配置且仅改开关/地址）放过 apiKey 空
 * @returns {{valid:boolean, errors:Object}} `errors` 仅含不通过字段的中文提示
 */
export function validateLlmConfig(form, { requireApiKey = true } = {}) {
  const f = form || {}
  const errors = {}
  if (!f.provider) errors.provider = '请选择服务商'
  if (!f.baseUrl || !/^https?:\/\/.+/.test(String(f.baseUrl).trim())) {
    errors.baseUrl = '请填写合法的 baseUrl（http(s):// 开头）'
  }
  if (!f.model || !String(f.model).trim()) errors.model = '请填写模型名称'
  if (requireApiKey && (!f.apiKey || !String(f.apiKey).trim())) errors.apiKey = '请填写 API Key'
  return { valid: Object.keys(errors).length === 0, errors }
}

/**
 * 前端兜底脱敏（后端 `apiKeyMask` 缺失时的本地兜底，05 第 2.1 章回显格式 `sk****abcd`）。
 *
 * <p>规则：保留前 2 位 + `****` + 末 4 位；过短则整体打码。本端**绝不持有/展示明文**。
 *
 * @param {string} [key] 明文 Key（仅在兜底场景本地计算，不持久化）
 * @returns {string} 脱敏串，空输入返回空串
 */
export function maskApiKey(key) {
  const k = typeof key === 'string' ? key : ''
  if (!k) return ''
  if (k.length <= 6) return '****'
  return `${k.slice(0, 2)}****${k.slice(-4)}`
}

/**
 * 容错解析 LLM 配置响应（05 第 2.1 章 `GET /ai/config` 的 `data`）。
 *
 * <p>响应**不回显明文 Key**，只给 `apiKeyMask`；`baseUrl` 后端示例未列、按需容忍。
 *
 * @param {Object} [data] 统一响应的 `data`
 * @returns {{elderId:string, provider:string, model:string, baseUrl:string, apiKeyMask:string, enabled:boolean}}
 */
export function parseLlmConfig(data) {
  const d = data || {}
  return {
    elderId: typeof d.elderId === 'string' ? d.elderId : '',
    provider: typeof d.provider === 'string' ? d.provider : '',
    model: typeof d.model === 'string' ? d.model : '',
    baseUrl: typeof d.baseUrl === 'string' ? d.baseUrl : '',
    apiKeyMask: typeof d.apiKeyMask === 'string' ? d.apiKeyMask : '',
    enabled: d.enabled === true,
  }
}

// ————————————————— AI 问答（spec 11）—————————————————

export const AI_CHAT_DISCLAIMER = '本回答由 AI 生成，仅供参考，用药与设备调整请由监护人 / 医生决策。'

/** 推荐问题（空状态 2×2 卡片）。 */
export const CHAT_SUGGESTIONS = [
  '这个药是治什么的？',
  '我最近服药情况怎么样？',
  '这两种药能一起吃吗？',
  '环境对健康有什么影响？',
]

/** 组装问答请求体：history 只保留最近 10 条、role 规范化。 */
export function buildChatPayload({ elderId, question, history, medicineIds, rangeDays = 14 } = {}) {
  if (!elderId) throw new Error('elderId 不能为空')
  if (!question || !String(question).trim()) throw new Error('question 不能为空')
  const to = new Date()
  const from = new Date(to.getTime() - Math.min(Math.max(1, Number(rangeDays) || 14), 90) * DAY_MS)
  const payload = {
    elderId,
    question: String(question).trim().slice(0, 500),
    range: { from: from.toISOString(), to: to.toISOString() },
  }
  if (Array.isArray(history) && history.length) {
    payload.history = history.slice(-10).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || '').slice(0, 1000),
    }))
  }
  if (Array.isArray(medicineIds) && medicineIds.length) payload.medicineIds = medicineIds
  return payload
}

/** 问答流式初始状态。 */
export function initialChatState() {
  return { answer: '', citations: [], charts: [], disclaimer: '', done: false }
}

/** 问答流式帧 reducer：delta 追加答案，done 落定引用/图表/声明。 */
export function applyChatFrame(state, frame) {
  const s = state || initialChatState()
  if (!frame) return s
  if (frame.type === 'delta') {
    return { ...s, answer: s.answer + (frame.content || '') }
  }
  if (frame.type === 'done') {
    return {
      ...s,
      citations: Array.isArray(frame.citations) ? frame.citations : s.citations,
      charts: Array.isArray(frame.charts) ? frame.charts : s.charts,
      disclaimer: frame.disclaimer || s.disclaimer || AI_CHAT_DISCLAIMER,
      answer: s.answer || (typeof frame.answer === 'string' ? frame.answer : ''),
      done: true,
    }
  }
  return s
}

/** 容错解析问答响应（后端 non_null 会省略空字段）。 */
export function parseChat(data) {
  const d = data || {}
  return {
    answer: typeof d.answer === 'string' ? d.answer : '',
    citations: Array.isArray(d.citations) ? d.citations : [],
    charts: Array.isArray(d.charts) ? d.charts : [],
    disclaimer: typeof d.disclaimer === 'string' && d.disclaimer ? d.disclaimer : AI_CHAT_DISCLAIMER,
  }
}
