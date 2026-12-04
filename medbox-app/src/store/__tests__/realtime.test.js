import { beforeEach, describe, expect, it, vi } from 'vitest'

const handlers = {}
const onEvent = vi.fn((type, handler) => {
  handlers[type] = handler
  return () => delete handlers[type]
})
const bumpUnreadCount = vi.fn()
const notifyAlarm = vi.fn()
const notifyReminder = vi.fn()

vi.mock('@/store/ws.js', () => ({
  onEvent,
  WS_EVENT: { ALARM: 'ALARM', REMINDER: 'REMINDER' },
}))
vi.mock('@/store/alarm.js', () => ({ bumpUnreadCount }))
vi.mock('@/utils/notify.js', () => ({ notifyAlarm, notifyReminder }))

beforeEach(() => {
  Object.keys(handlers).forEach((k) => delete handlers[k])
  onEvent.mockClear()
  bumpUnreadCount.mockClear()
  notifyAlarm.mockClear()
  notifyReminder.mockClear()
  vi.resetModules()
})

async function loadRealtime() {
  const mod = await import('@/store/realtime.js')
  mod._resetRealtimeNotifyForTest()
  return mod
}

describe('store/realtime.js 实时通知编排（JS 层，不依赖组件 mounted）', () => {
  it('startRealtimeNotify 订阅 ALARM 与 REMINDER 两个事件', async () => {
    const { startRealtimeNotify } = await loadRealtime()
    expect(startRealtimeNotify()).toBe(true)
    expect(onEvent).toHaveBeenCalledTimes(2)
    expect(onEvent.mock.calls.map((c) => c[0])).toEqual(['ALARM', 'REMINDER'])
  })

  it('ALARM 帧 → 未读 +1 且发系统通知', async () => {
    const { startRealtimeNotify } = await loadRealtime()
    startRealtimeNotify()
    const frame = { type: 'ALARM', payload: { type: 'MISS', message: '漏服' } }
    handlers.ALARM(frame)
    expect(bumpUnreadCount).toHaveBeenCalledWith(1)
    expect(notifyAlarm).toHaveBeenCalledWith(frame)
  })

  it('REMINDER 帧 → 发服药提醒通知（不记未读）', async () => {
    const { startRealtimeNotify } = await loadRealtime()
    startRealtimeNotify()
    const frame = { type: 'REMINDER', payload: { cellNo: 1 } }
    handlers.REMINDER(frame)
    expect(notifyReminder).toHaveBeenCalledWith(frame)
    expect(bumpUnreadCount).not.toHaveBeenCalled()
  })

  it('幂等：重复调用只订阅一次', async () => {
    const { startRealtimeNotify } = await loadRealtime()
    expect(startRealtimeNotify()).toBe(true)
    expect(startRealtimeNotify()).toBe(false)
    expect(onEvent).toHaveBeenCalledTimes(2)
  })
})
