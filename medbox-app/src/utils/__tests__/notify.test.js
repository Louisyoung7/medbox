import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let pushed = []
let canNotifyFlag = true

beforeEach(() => {
  pushed = []
  canNotifyFlag = true
  vi.stubGlobal('uni', {
    createPushMessage: (opts) => {
      pushed.push(opts)
      if (opts.success) opts.success()
    },
  })
  vi.resetModules()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function loadNotify() {
  return await import('@/utils/notify.js')
}

function alarmFrame(payload) {
  return { type: 'ALARM', id: 'e-1', topic: 'alarm', ts: 1, payload }
}

describe('notify.js 系统通知栏封装', () => {
  describe('canNotify', () => {
    it('uni.createPushMessage 存在时返回 true', async () => {
      const { canNotify } = await loadNotify()
      expect(canNotify()).toBe(true)
    })

    it('非 APP 环境（无 createPushMessage）返回 false', async () => {
      vi.stubGlobal('uni', {})
      const { canNotify } = await loadNotify()
      expect(canNotify()).toBe(false)
    })

    it('uni 根本不存在时返回 false 且不抛异常', async () => {
      vi.stubGlobal('uni', undefined)
      const { canNotify } = await loadNotify()
      expect(canNotify()).toBe(false)
    })
  })

  describe('notifyAlarm：4 种告警类型', () => {
    it('MISS 漏服 → 标题「用药告警」+ 级别，content 用后端 message', async () => {
      const { notifyAlarm } = await loadNotify()
      const ok = notifyAlarm(alarmFrame({ type: 'MISS', level: 'CRITICAL', message: '1 号格 08:00 漏服', alarmId: 'a-1' }))
      expect(ok).toBe(true)
      expect(pushed).toHaveLength(1)
      expect(pushed[0].title).toBe('用药告警 · 严重')
      expect(pushed[0].content).toBe('1 号格 08:00 漏服')
      expect(pushed[0].cover).toBe(false)
      expect(pushed[0].payload).toEqual({ medboxType: 'ALARM', alarmId: 'a-1', route: '/pages/alarm/list' })
    })

    it('ENV 环境超标 → 标题「环境告警」', async () => {
      const { notifyAlarm } = await loadNotify()
      notifyAlarm(alarmFrame({ type: 'ENV', level: 'WARN', message: '温度超标' }))
      expect(pushed[0].title).toBe('环境告警 · 警告')
    })

    it('DEVICE_OFFLINE 设备离线 → 标题「设备告警」', async () => {
      const { notifyAlarm } = await loadNotify()
      notifyAlarm(alarmFrame({ type: 'DEVICE_OFFLINE', level: 'INFO', message: '设备离线' }))
      expect(pushed[0].title).toBe('设备告警 · 提示')
    })

    it('DEVICE_FAULT 设备故障 → 标题「设备故障」', async () => {
      const { notifyAlarm } = await loadNotify()
      notifyAlarm(alarmFrame({ type: 'DEVICE_FAULT', level: 'WARN', message: '设备故障' }))
      expect(pushed[0].title).toBe('设备故障 · 警告')
    })

    it('未知 type → 兜底标题，不抛异常', async () => {
      const { notifyAlarm } = await loadNotify()
      notifyAlarm(alarmFrame({ type: 'UNKNOWN', message: 'x' }))
      expect(pushed[0].title).toContain('告警')
    })

    it('缺 level / message → 兜底文案', async () => {
      const { notifyAlarm } = await loadNotify()
      notifyAlarm(alarmFrame({ type: 'MISS' }))
      expect(pushed[0].title).toBe('用药告警')
      expect(pushed[0].content).toBe('收到一条告警')
    })
  })

  describe('notifyReminder：服药提醒', () => {
    it('有 cellNo → 只提格号与时间，cover 覆盖上一条', async () => {
      const { notifyReminder } = await loadNotify()
      const ok = notifyReminder({ type: 'REMINDER', payload: { planId: 'p-1', cellNo: 2 } })
      expect(ok).toBe(true)
      expect(pushed[0].title).toBe('服药提醒')
      expect(pushed[0].content).toBe('2 号格（午间） 将在开格时间解锁，请按时取药')
      expect(pushed[0].cover).toBe(true)
      expect(pushed[0].payload).toEqual({ medboxType: 'REMINDER', planId: 'p-1', route: '/pages/plan/plan' })
    })

    it('无 cellNo → 兜底「请按时取药」', async () => {
      const { notifyReminder } = await loadNotify()
      notifyReminder({ type: 'REMINDER', payload: {} })
      expect(pushed[0].content).toBe('请按时取药')
    })

    it('连续两条提醒各自 cover:true（不刷屏）', async () => {
      const { notifyReminder } = await loadNotify()
      notifyReminder({ type: 'REMINDER', payload: { cellNo: 1 } })
      notifyReminder({ type: 'REMINDER', payload: { cellNo: 2 } })
      expect(pushed).toHaveLength(2)
      expect(pushed.every((p) => p.cover === true)).toBe(true)
    })
  })

  describe('非业务帧与降级', () => {
    it('PONG / RESYNC / PLAN_SYNC 帧调用 notifyAlarm 也不会产生告警文案（调用方不调用即可）', async () => {
      const { notifyAlarm } = await loadNotify()
      // 防御性：即便误传非告警帧，也只是兜底标题，不会崩
      notifyAlarm({ type: 'PONG', payload: {} })
      expect(pushed).toHaveLength(1)
    })

    it('createPushMessage 抛异常 → 静默降级返回 false', async () => {
      vi.stubGlobal('uni', {
        createPushMessage: () => {
          throw new Error('module missing')
        },
      })
      const { notifyAlarm } = await loadNotify()
      expect(() => notifyAlarm(alarmFrame({ type: 'MISS', message: 'x' }))).not.toThrow()
      expect(notifyAlarm(alarmFrame({ type: 'MISS', message: 'x' }))).toBe(false)
    })

    it('非 APP 环境调用 notifyAlarm / notifyReminder 不发起通知', async () => {
      vi.stubGlobal('uni', {})
      const { notifyAlarm, notifyReminder } = await loadNotify()
      expect(notifyAlarm(alarmFrame({ type: 'MISS' }))).toBe(false)
      expect(notifyReminder({ type: 'REMINDER', payload: {} })).toBe(false)
      expect(pushed).toHaveLength(0)
    })
  })

  describe('resolveNotificationRoute：点击通知跳转', () => {
    it('对象形式 payload → 返回 route', async () => {
      const { resolveNotificationRoute } = await loadNotify()
      expect(resolveNotificationRoute({ payload: { medboxType: 'ALARM', route: '/pages/alarm/list' } })).toBe('/pages/alarm/list')
    })

    it('JSON 字符串形式 → 返回 route', async () => {
      const { resolveNotificationRoute } = await loadNotify()
      expect(resolveNotificationRoute(JSON.stringify({ payload: { medboxType: 'REMINDER', route: '/pages/plan/plan' } }))).toBe('/pages/plan/plan')
    })

    it('顶层直接带 medboxType/route（无 payload 包裹）→ 也能解析', async () => {
      const { resolveNotificationRoute } = await loadNotify()
      expect(resolveNotificationRoute({ medboxType: 'ALARM', route: '/pages/alarm/list' })).toBe('/pages/alarm/list')
    })

    it('非本项目通知（无 medboxType）→ 返回空串', async () => {
      const { resolveNotificationRoute } = await loadNotify()
      expect(resolveNotificationRoute({ payload: { route: '/pages/alarm/list' } })).toBe('')
    })

    it('route 非绝对路径 → 返回空串（防跳转注入）', async () => {
      const { resolveNotificationRoute } = await loadNotify()
      expect(resolveNotificationRoute({ payload: { medboxType: 'ALARM', route: 'pages/alarm/list' } })).toBe('')
    })

    it('非法 JSON / null → 返回空串不抛异常', async () => {
      const { resolveNotificationRoute } = await loadNotify()
      expect(resolveNotificationRoute('not json')).toBe('')
      expect(resolveNotificationRoute(null)).toBe('')
    })
  })
})
