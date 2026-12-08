/**
 * 语音录制封装（spec 11 §7）：长按录音 → 停止 → 上传转写 → 文字填入输入框。
 *
 * <p>本文件只封装平台差异与权限引导，不含网络逻辑（上传走 `api/ai.js` 的 `transcribeAudio`）。
 * 纯函数与回调均可单测；H5 无录音能力时由页面降级为打字输入。
 */

/** 当前环境是否具备录音管理器（App 端；H5 由页面强制打字模式）。 */
export function isVoiceSupported() {
  return typeof uni !== 'undefined' && typeof uni.getRecorderManager === 'function'
}

/**
 * 申请麦克风权限。App 端走 `plus.android.requestPermissions`，其余环境走 `uni.authorize`。
 * @returns {Promise<boolean>} 是否获得权限
 */
export function ensureRecordPermission() {
  return new Promise((resolve) => {
    if (typeof plus !== 'undefined' && plus && plus.android &&
        typeof plus.android.requestPermissions === 'function') {
      plus.android.requestPermissions(
        ['android.permission.RECORD_AUDIO'],
        (result) => {
          const denied = (result && result.deniedAlways) || []
          const present = (result && result.deniedPresent) || []
          resolve(denied.length === 0 && present.length === 0)
        },
        () => resolve(false),
      )
      return
    }
    if (typeof uni !== 'undefined' && typeof uni.authorize === 'function') {
      uni.authorize({
        scope: 'scope.record',
        success: () => resolve(true),
        fail: () => resolve(false),
      })
      return
    }
    resolve(true)
  })
}

/**
 * 创建录音器：每次录音新建，避免多页面残留 onStop 回调。
 * @param {{onStop:(path:string)=>void, onError:(err:*)=>void}} handlers
 * @returns {{start:Function, stop:Function}}
 */
export function createRecorder(handlers = {}) {
  const manager = uni.getRecorderManager()
  manager.onStop((res) => handlers.onStop && handlers.onStop(res && res.tempFilePath ? res.tempFilePath : ''))
  manager.onError((err) => handlers.onError && handlers.onError(err))
  return {
    start() {
      manager.start({
        duration: 60000,
        format: 'mp3',
        sampleRate: 16000,
        numberOfChannels: 1,
        encodeQuality: 'low',
      })
    },
    stop() {
      try {
        manager.stop()
      } catch (e) {
        handlers.onError && handlers.onError(e)
      }
    },
  }
}
