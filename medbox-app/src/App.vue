<script>
import { setupAuth } from '@/store/auth.js'
import { connect } from '@/store/ws.js'
import { checkAndPromptUpdate } from '@/store/update.js'
import { resolveNotificationRoute } from '@/utils/notify.js'
import { startRealtimeNotify } from '@/store/realtime.js'
import {
  loadVisibleElderIds,
  refreshAfterForeground,
  getAlarmState,
} from '@/store/alarm.js'

export default {
  onLaunch: function () {
    // feat/app-system-notify：JS 层单例订阅 ALARM/REMINDER → 系统通知 + 未读角标。
    // 不能挂在 App.vue 的 template 组件里（App-PLUS 端不渲染，mounted 不触发）。
    startRealtimeNotify()
    // feat/mp-auth：注入 40101 接管 → 装路由守卫 → 静默校验本地登录态
    // （access token 已过期但 refresh 仍有效时，这里会顺带完成静默续期）
    setupAuth().then((loggedIn) => {
      // feat/mp-ws：已登录才起长连接；监护人需显式传可见老人（由设备列表推导）
      if (loggedIn) this.bootstrapRealtime()
    })
    // feat/app-release：APK 启动静默查新版本，有更新才弹窗；H5 / 断网时不打扰
    checkAndPromptUpdate()
    // feat/app-system-notify：监听系统通知点击，冷启动时跳对应页面
    this.setupPushListener()
  },
  onShow: function () {
    // 切后台系统会掐断长连接，回前台幂等补连；监护人传已知 elderIds，老人端由 ws 默认自己
    connect({ elderIds: getAlarmState().elderIds })
    // 补拉未读角标与最新记录（WS 断连期间漏掉的告警在此兜底，不重复弹窗）
    refreshAfterForeground()
    // 后台被通知唤醒（非冷启动）时 onPushMessage 的 click 也会触发，这里兜底处理待跳转路由
    this.flushPendingNotifyRoute()
  },
  onHide: function () {
    // 不主动断开：断开后后端补推窗口（10 分钟）照样推进，回前台补连还能补到事件
  },
  data() {
    return {
      pendingNotifyRoute: '',
    }
  },
  methods: {
    async bootstrapRealtime() {
      await loadVisibleElderIds()
      connect({ elderIds: getAlarmState().elderIds })
      refreshAfterForeground()
    },
    // feat/app-system-notify：本地通知点击 → 解析 payload.route 跳转
    setupPushListener() {
      // #ifdef APP-PLUS
      if (!uni.onPushMessage) return
      uni.onPushMessage((res) => {
        if (!res || res.type !== 'click') return
        const route = resolveNotificationRoute(res.data)
        if (!route) return
        // 冷启动时页面栈未必就绪，缓存到 data；onShow 里统一跳
        this.pendingNotifyRoute = route
        this.flushPendingNotifyRoute()
      })
      // #endif
    },
    flushPendingNotifyRoute() {
      const route = this.pendingNotifyRoute
      if (!route) return
      this.pendingNotifyRoute = ''
      // 短暂延迟让首页完成挂载，避免 navigateTo 打在空白栈上
      setTimeout(() => {
        uni.navigateTo({ url: route })
      }, 100)
    },
  },
}
</script>

<template>
  <!-- App.vue 的 template 在 App-PLUS 端不渲染：弹窗组件改挂到真实页面（首页），
       系统通知订阅已移到 JS 层的 startRealtimeNotify()，不依赖组件树。 -->
</template>

<style>
/*每个页面公共css */
</style>
