import { afterEach, describe, expect, it, vi } from 'vitest'
import { isVoiceSupported, ensureRecordPermission, createRecorder } from '@/utils/voice.js'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('isVoiceSupported', () => {
  it('无 uni 或无 getRecorderManager → false', () => {
    vi.stubGlobal('uni', {})
    expect(isVoiceSupported()).toBe(false)
  })
  it('有 getRecorderManager → true', () => {
    vi.stubGlobal('uni', { getRecorderManager: () => {} })
    expect(isVoiceSupported()).toBe(true)
  })
})

describe('ensureRecordPermission', () => {
  it('App 端授权成功', async () => {
    vi.stubGlobal('plus', {
      android: {
        requestPermissions: (_perms, ok) => ok({ deniedAlways: [], deniedPresent: [] }),
      },
    })
    expect(await ensureRecordPermission()).toBe(true)
  })
  it('App 端拒绝权限 → false', async () => {
    vi.stubGlobal('plus', {
      android: {
        requestPermissions: (_perms, ok) => ok({ deniedAlways: ['android.permission.RECORD_AUDIO'], deniedPresent: [] }),
      },
    })
    expect(await ensureRecordPermission()).toBe(false)
  })
  it('App 端 requestPermissions 报错 → false', async () => {
    vi.stubGlobal('plus', {
      android: { requestPermissions: (_p, _ok, fail) => fail(new Error('denied')) },
    })
    expect(await ensureRecordPermission()).toBe(false)
  })
  it('非 App 端走 uni.authorize', async () => {
    vi.stubGlobal('plus', undefined)
    vi.stubGlobal('uni', { authorize: ({ success }) => success() })
    expect(await ensureRecordPermission()).toBe(true)
  })
  it('uni.authorize 失败 → false', async () => {
    vi.stubGlobal('plus', undefined)
    vi.stubGlobal('uni', { authorize: ({ fail }) => fail() })
    expect(await ensureRecordPermission()).toBe(false)
  })
})

describe('createRecorder', () => {
  it('start 用 mp3 / 16k / 单声道，stop 回传录音路径', () => {
    let stopHandler
    let startArgs
    vi.stubGlobal('uni', {
      getRecorderManager: () => ({
        onStop: (fn) => { stopHandler = fn },
        onError: () => {},
        start: (args) => { startArgs = args },
        stop: () => stopHandler({ tempFilePath: '/tmp/voice.mp3' }),
      }),
    })
    let path = ''
    const rec = createRecorder({ onStop: (p) => { path = p } })
    rec.start()
    expect(startArgs).toMatchObject({ format: 'mp3', sampleRate: 16000, numberOfChannels: 1 })
    rec.stop()
    expect(path).toBe('/tmp/voice.mp3')
  })
  it('onStop 无 tempFilePath → 回传空串', () => {
    let stopHandler
    vi.stubGlobal('uni', {
      getRecorderManager: () => ({
        onStop: (fn) => { stopHandler = fn },
        onError: () => {},
        start: () => {},
        stop: () => {},
      }),
    })
    let path = 'x'
    createRecorder({ onStop: (p) => { path = p } })
    stopHandler({})
    expect(path).toBe('')
  })
  it('stop 抛错 → 走 onError 不中断', () => {
    vi.stubGlobal('uni', {
      getRecorderManager: () => ({
        onStop: () => {},
        onError: () => {},
        start: () => {},
        stop: () => { throw new Error('boom') },
      }),
    })
    let err = null
    const rec = createRecorder({ onError: (e) => { err = e } })
    rec.stop()
    expect(err).toBeTruthy()
  })
})
