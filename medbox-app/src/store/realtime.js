/**
 * 实时事件通知编排（feat/app-system-notify 修复）。
 *
 * <p>**为什么不在 AlarmRealtime 组件里做这件事**：uni-app App-PLUS 端 App.vue 的
 * `<template>` 不会渲染成组件树，挂在其中的组件不会 `mounted`，其 `onEvent` 订阅
 * 就不会注册 —— 这正是"告警帧到了、状态条更新了，但弹窗与系统通知都不触发"的根因。
 * 系统通知与未读角标都不依赖 UI，因此在 JS 层单例订阅，由 App.vue 的 `onLaunch` 调用，
 * 覆盖前后台与所有页面。
 *
 * <p>**职责划分**：本模块只负责"系统通知 + 未读角标"；应用内弹窗 UI 仍由
 * `AlarmRealtime` 组件订阅（挂在真实渲染的页面里）。两者订阅同一事件但各司其职，
 * 不会重复发通知。
 */
import { onEvent, WS_EVENT } from '@/store/ws.js'
import { bumpUnreadCount } from '@/store/alarm.js'
import { notifyAlarm, notifyReminder } from '@/utils/notify.js'

let started = false

/**
 * 启动实时通知订阅（幂等）：App.vue `onLaunch` 调用一次。
 *
 * @returns {boolean} 是否本次真正启动（重复调用返回 false）
 */
export function startRealtimeNotify() {
  if (started) return false
  started = true

  onEvent(WS_EVENT.ALARM, (frame) => {
    bumpUnreadCount(1)
    notifyAlarm(frame)
  })
  onEvent(WS_EVENT.REMINDER, (frame) => {
    notifyReminder(frame)
  })
  return true
}

/** 仅供测试重置单例状态（业务代码不要调用）。 */
export function _resetRealtimeNotifyForTest() {
  started = false
}
