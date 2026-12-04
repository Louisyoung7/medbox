/**
 * 系统通知栏封装（feat/app-system-notify）。
 *
 * <p>采用本地通知 `uni.createPushMessage`：断网可发、无需云端、无需 cid，
 * 契合本项目纯局域网部署（spec/01 §0）。仅在 APP-PLUS 生效，H5 / 小程序静默跳过。
 *
 * <p>触发源是 WS 帧（src/store/ws.js onEvent），不是服务端推送：
 * App 进程存活（前台/后台）时收到帧 → 本地通知栏消息；进程被杀时无解（局域网架构限制）。
 *
 * <p>告警 type 枚举以 src/utils/alarm.js 的 ALARM_TYPE 为准：
 * MISS / ENV / DEVICE_OFFLINE / DEVICE_FAULT。
 */

import { ALARM_TYPE, alarmLevelLabel, cellLabel } from '@/utils/alarm.js'

/** 通知点击 payload 里的业务类型，便于跳转时区分来源。 */
export const NOTIFY_TYPE = {
  ALARM: 'ALARM',
  REMINDER: 'REMINDER',
}

/** 告警 type → 通知标题前缀。 */
const ALARM_TITLE_PREFIX = {
  [ALARM_TYPE.MISS]: '用药告警',
  [ALARM_TYPE.ENV]: '环境告警',
  [ALARM_TYPE.DEVICE_OFFLINE]: '设备告警',
  [ALARM_TYPE.DEVICE_FAULT]: '设备故障',
}

/**
 * 是否具备本地通知能力。
 *
 * <p>运行时判断而非仅靠条件编译：H5 / 小程序里 `uni.createPushMessage` 不存在，返回 false；
 * APP-PLUS 且打包含 Push 模块时为 true。便于单测 stub 与真机降级。
 *
 * @returns {boolean}
 */
export function canNotify() {
  return typeof uni !== 'undefined' && typeof uni.createPushMessage === 'function'
}

/**
 * 发一条系统通知栏消息（纯封装，任何失败都静默降级，不影响业务）。
 *
 * @param {Object} opts
 * @param {string} opts.title 通知标题（Android 支持；iOS 固定应用名）
 * @param {string} opts.content 通知栏文本
 * @param {Object} opts.payload 点击通知时带回的业务数据（含 route）
 * @param {boolean} [opts.cover=false] 是否覆盖上一条通知
 * @returns {boolean} 是否已发起创建调用
 */
/** 诊断结果缓存 key（跨页面 / 跨模块实例可靠读取，替代模块级变量） */
const NOTIFY_TRACE_KEY = '__medbox_notify_trace'

/** 把通知调用结果写入本地缓存（诊断用，任何异常都吞掉） */
function traceNotify(ok, msg, title) {
  try {
    if (typeof uni !== 'undefined' && uni.setStorageSync) {
      uni.setStorageSync(NOTIFY_TRACE_KEY, JSON.stringify({ ok, msg, title, ts: Date.now() }))
    }
  } catch (e) {
    // 诊断写入失败不影响主流程
  }
}

/** 读取最近一次通知调用结果（诊断页调用） */
export function getNotifyTrace() {
  try {
    if (typeof uni !== 'undefined' && uni.getStorageSync) {
      return uni.getStorageSync(NOTIFY_TRACE_KEY) || ''
    }
  } catch (e) {
    // ignore
  }
  return ''
}

export function pushLocalNotification({ title, content, payload, cover = false } = {}) {
  if (!canNotify()) {
    traceNotify(false, 'createPushMessage 不可用', title)
    return false
  }
  try {
    uni.createPushMessage({
      title,
      content,
      payload,
      cover,
      success() { traceNotify(true, '已创建', title) },
      fail(err) { traceNotify(false, JSON.stringify(err), title) },
    })
    traceNotify(true, '已调用(等回调)', title)
    return true
  } catch (e) {
    // 模块缺失 / 权限未开等异常一律静默，不打断 WS 帧处理
    traceNotify(false, '异常:' + (e && e.message), title)
    return false
  }
}

/**
 * 把一条 ALARM 帧转成系统通知。
 *
 * <p>content 直接用后端 payload.message（MISS 文案只提格号与时间，不含药品信息）。
 * 多条告警不覆盖（cover:false），各自保留在通知栏。
 *
 * @param {Object} frame WS ALARM 帧
 * @returns {boolean} 是否已发起创建调用
 */
export function notifyAlarm(frame) {
  const p = (frame && frame.payload) || {}
  const prefix = ALARM_TITLE_PREFIX[p.type] || 'MedBox 告警'
  const level = p.level ? ` · ${alarmLevelLabel(p.level)}` : ''
  return pushLocalNotification({
    title: prefix + level,
    content: p.message || '收到一条告警',
    payload: {
      medboxType: NOTIFY_TYPE.ALARM,
      alarmId: p.alarmId,
      route: '/pages/alarm/list',
    },
    cover: false,
  })
}

/**
 * 把一条 REMINDER 帧转成系统通知。
 *
 * <p>content 只提格号与时间（沿用 AlarmRealtime.vue 文案），不含药品信息。
 * 连续提醒覆盖上一条（cover:true），避免刷屏。
 *
 * @param {Object} frame WS REMINDER 帧
 * @returns {boolean} 是否已发起创建调用
 */
export function notifyReminder(frame) {
  const p = (frame && frame.payload) || {}
  const label = cellLabel(p.cellNo)
  const content = label ? `${label} 将在开格时间解锁，请按时取药` : '请按时取药'
  return pushLocalNotification({
    title: '服药提醒',
    content,
    payload: {
      medboxType: NOTIFY_TYPE.REMINDER,
      planId: p.planId,
      route: '/pages/plan/plan',
    },
    cover: true,
  })
}

/**
 * 从 `uni.onPushMessage` 的 click 事件里解析出要跳转的页面路由。
 *
 * <p>payload 经 `uni.createPushMessage` 回传时可能是对象，也可能是 JSON 字符串，
 * 这里统一兜底解析；不是本项目发的通知（无 medboxType）返回空串。
 *
 * @param {*} data uni.onPushMessage res.data
 * @returns {string} 页面路径（如 '/pages/alarm/list'），无有效路由时返回 ''
 */
export function resolveNotificationRoute(data) {
  let obj = data
  if (typeof obj === 'string') {
    try {
      obj = JSON.parse(obj)
    } catch (e) {
      return ''
    }
  }
  if (!obj || typeof obj !== 'object') return ''
  const payload = obj.payload && typeof obj.payload === 'object' ? obj.payload : obj
  if (payload.medboxType !== NOTIFY_TYPE.ALARM && payload.medboxType !== NOTIFY_TYPE.REMINDER) {
    return ''
  }
  return typeof payload.route === 'string' && payload.route.startsWith('/') ? payload.route : ''
}
