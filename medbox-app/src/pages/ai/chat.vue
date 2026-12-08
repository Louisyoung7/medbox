<template>
  <view class="chat">
    <!-- 顶栏（固定） -->
    <view class="chat__bar">
      <view class="chat__bar-left" @click="onSettings">
        <text class="chat__bar-icon">≡</text>
        <text class="chat__bar-elder">{{ elderId || '选择老人' }}</text>
      </view>
      <text class="chat__bar-title">AI 问答助手</text>
      <view class="chat__bar-right" @click="onNewChat"><text class="chat__bar-icon">＋</text><text>新对话</text></view>
    </view>

    <!-- 消息流 -->
    <scroll-view class="chat__stream" scroll-y :scroll-top="scrollTop" :enhanced="true">
      <!-- 空状态 -->
      <view v-if="!messages.length" class="empty">
        <view class="empty__logo">AI</view>
        <view class="empty__hello">你好，我能帮你什么？</view>
        <view class="empty__grid">
          <view v-for="(q, i) in suggestions" :key="i" class="empty__card" @click="send(q)">{{ q }}</view>
        </view>
      </view>

      <!-- 对话消息 -->
      <view v-for="(m, i) in messages" :key="i" class="msg" :class="'msg--' + m.role">
        <view v-if="m.role === 'assistant'" class="msg__avatar">AI</view>
        <view class="msg__body">
          <view v-if="m.role === 'user'" class="msg__bubble">{{ m.content }}</view>
          <block v-else>
            <view class="msg__bubble msg__bubble--ai">
              <MarkdownView :content="m.content" />
              <view v-if="m.streaming" class="msg__cursor">▍</view>
            </view>
            <ChatChartCard v-for="(c, ci) in m.charts" :key="'c' + ci" :spec="c" />
            <view v-if="m.citations.length" class="msg__citations">
              <view
                v-for="(ct, ci) in m.citations"
                :key="'ct' + ci"
                class="msg__cite"
                @click="toggleCitation(i, ci)"
              >{{ ct.label || ct.type || '来源' }}</view>
            </view>
            <view v-if="m.citations.length" class="msg__cite-detail" v-show="expanded[i]">
              <view v-for="(ct, ci) in m.citations" :key="'d' + ci">{{ ct.label }} {{ ct.url }}</view>
            </view>
            <view class="msg__disclaimer">{{ m.disclaimer }}</view>
            <view class="msg__ops">
              <text @click="copyMessage(i)">复制</text>
              <text @click="regenerate(i)">重新生成</text>
            </view>
          </block>
        </view>
      </view>

      <view v-if="errorMsg" class="chat__error">{{ errorMsg }}</view>
    </scroll-view>

    <!-- 输入区（固定底部） -->
    <view class="chat__input">
      <view v-if="inputMode === 'voice'" class="voice-btn" :class="{ 'voice-btn--recording': recording }"
        @touchstart.prevent="onVoiceStart" @touchmove.prevent="onVoiceMove"
        @touchend.prevent="onVoiceEnd" @touchcancel.prevent="onVoiceCancel">
        {{ recording ? (voiceCancelled ? '松开 取消' : '松开 发送 · ' + voiceSeconds + 's') : '按住 说话' }}
      </view>
      <view v-else class="text-input-row">
        <textarea
          class="text-input"
          v-model="draft"
          :auto-height="true"
          placeholder="输入你的问题…"
          :maxlength="500"
          @confirm="send()"
        />
        <view class="send-btn" :class="{ 'send-btn--on': !!draft.trim() }" @click="send()">发送</view>
      </view>
      <view class="input-mode" @click="toggleMode">{{ inputMode === 'voice' ? '⌨ 切换打字' : '🎤 切换语音' }}</view>
    </view>
  </view>
</template>

<script>
import { streamChat, transcribeAudio } from '@/api/ai.js'
import { isVoiceSupported, ensureRecordPermission, createRecorder } from '@/utils/voice.js'
import { CHAT_SUGGESTIONS, AI_CHAT_DISCLAIMER } from '@/utils/ai.js'
import { getUserId, getRole } from '@/store/user.js'
import { loadVisibleElderIds, getAlarmState } from '@/store/alarm.js'
import MarkdownView from '@/components/MarkdownView.vue'
import ChatChartCard from '@/components/ChatChartCard.vue'

const MODE_KEY = 'aiInputMode'

export default {
  name: 'AiChatPage',
  components: { MarkdownView, ChatChartCard },
  data() {
    return {
      elderId: '',
      messages: [],
      draft: '',
      inputMode: 'voice',
      recording: false,
      voiceCancelled: false,
      voiceSeconds: 0,
      recordStartY: 0,
      voiceTimer: null,
      recorder: null,
      expanded: {},
      errorMsg: '',
      scrollTop: 0,
      suggestions: CHAT_SUGGESTIONS,
      aborter: null,
    }
  },
  onLoad() {
    this.resolveElderId()
    const saved = uni.getStorageSync(MODE_KEY)
    if (saved === 'voice' || saved === 'text') this.inputMode = saved
    // #ifdef H5
    if (this.inputMode === 'voice') this.inputMode = 'text'
    // #endif
  },
  onUnload() {
    if (this.aborter) this.aborter.abort()
    if (this.voiceTimer) clearInterval(this.voiceTimer)
  },
  methods: {
    /** 解析提问对象：老人取自己；监护人取可见老人首个（复用 store/alarm 推导）。 */
    async resolveElderId() {
      const role = getRole()
      if (role === 'GUARDIAN') {
        try {
          const ids = await loadVisibleElderIds()
          const list = ids && ids.length ? ids : getAlarmState().elderIds || []
          this.elderId = getAlarmState().currentElderId || list[0] || ''
        } catch (e) {
          this.elderId = ''
        }
      } else {
        this.elderId = getUserId() || ''
      }
    },
    onSettings() {
      uni.navigateTo({ url: `/pages/ai/config?elderId=${this.elderId}` })
    },
    onNewChat() {
      if (this.aborter) this.aborter.abort()
      this.messages = []
      this.expanded = {}
      this.errorMsg = ''
      this.draft = ''
    },
    toggleMode() {
      this.inputMode = this.inputMode === 'voice' ? 'text' : 'voice'
      uni.setStorageSync(MODE_KEY, this.inputMode)
    },
    send(question) {
      const q = String(question || this.draft || '').trim()
      if (!q || !this.elderId) return
      this.errorMsg = ''
      this.messages.push({ role: 'user', content: q })
      this.draft = ''
      const assistant = {
        role: 'assistant',
        content: '',
        citations: [],
        charts: [],
        disclaimer: AI_CHAT_DISCLAIMER,
        streaming: true,
      }
      this.messages.push(assistant)
      const idx = this.messages.length - 1
      const history = this.messages
        .slice(0, -1)
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content }))

      this.aborter = streamChat(
        { elderId: this.elderId, question: q, history },
        {
          onDelta: (delta) => {
            assistant.content += delta
            this.$set(this.messages, idx, { ...assistant })
            this.scrollToBottom()
          },
          onDone: (chat) => {
            assistant.content = chat.answer || assistant.content
            assistant.citations = chat.citations || []
            assistant.charts = chat.charts || []
            assistant.disclaimer = chat.disclaimer || AI_CHAT_DISCLAIMER
            assistant.streaming = false
            this.$set(this.messages, idx, { ...assistant })
            this.scrollToBottom()
          },
          onError: (err) => {
            assistant.streaming = false
            assistant.content = assistant.content || (err && err.message) || '回答失败，请稍后重试'
            this.$set(this.messages, idx, { ...assistant })
            this.errorMsg = err && err.message ? err.message : ''
          },
        },
      )
    },
    scrollToBottom() {
      this.$nextTick(() => { this.scrollTop = this.messages.length * 10000 })
    },
    toggleCitation(msgIdx, citeIdx) {
      const key = `${msgIdx}-${citeIdx}`
      this.$set(this.expanded, key, !this.expanded[key])
    },
    copyMessage(i) {
      const m = this.messages[i]
      if (!m) return
      uni.setClipboardData({ data: m.content, success: () => uni.showToast({ title: '已复制', icon: 'none' }) })
    },
    regenerate(i) {
      const start = this.messages[i - 1]
      if (!start || start.role !== 'user') return
      this.messages.splice(i, 1)
      this.send(start.content)
    },
    async onVoiceStart(e) {
      if (!isVoiceSupported()) {
        this.inputMode = 'text'
        uni.showToast({ title: '当前环境不支持录音，请用打字输入', icon: 'none' })
        return
      }
      const ok = await ensureRecordPermission()
      if (!ok) {
        uni.showModal({
          title: '需要麦克风权限',
          content: '请在系统设置中允许使用麦克风，或切换打字输入',
          success: (r) => {
            if (r.confirm) this.toggleMode()
          },
        })
        return
      }
      this.voiceCancelled = false
      this.voiceSeconds = 0
      this.recordStartY = (e.touches && e.touches[0] && e.touches[0].clientY) || 0
      this.recorder = createRecorder({
        onStop: (path) => this.onVoiceStopped(path),
        onError: () => {
          this.recording = false
          uni.showToast({ title: '录音失败，请重试', icon: 'none' })
        },
      })
      this.recording = true
      this.recorder.start()
      this.voiceTimer = setInterval(() => { this.voiceSeconds += 1 }, 1000)
    },
    onVoiceMove(e) {
      if (!this.recording) return
      const y = (e.touches && e.touches[0] && e.touches[0].clientY) || 0
      if (this.recordStartY - y > 80) this.voiceCancelled = true
    },
    onVoiceEnd() {
      if (!this.recording || !this.recorder) return
      this.recording = false
      if (this.voiceTimer) {
        clearInterval(this.voiceTimer)
        this.voiceTimer = null
      }
      this.recorder.stop()
      this.recorder = null
    },
    onVoiceCancel() {
      this.voiceCancelled = true
      this.onVoiceEnd()
    },
    async onVoiceStopped(filePath) {
      if (this.voiceCancelled || !filePath) return
      uni.showLoading({ title: '正在转文字' })
      try {
        const text = await transcribeAudio({ elderId: this.elderId, filePath })
        this.draft = (this.draft ? this.draft + ' ' : '') + text
        uni.showToast({ title: '已转为文字，请确认发送', icon: 'none' })
      } catch (e) {
        this.errorMsg = (e && e.message) || '语音转文字失败，请重试'
      } finally {
        uni.hideLoading()
      }
    },
  },
}
</script>

<style scoped>
.chat { display: flex; flex-direction: column; height: 100vh; background: #f5f7fa; }
.chat__bar { position: fixed; top: 0; left: 0; right: 0; height: 96rpx; display: flex; align-items: center; justify-content: space-between; padding: 0 24rpx; background: #fff; border-bottom: 1rpx solid #eef1f6; z-index: 10; }
.chat__bar-icon { font-size: 32rpx; color: #3a7dff; }
.chat__bar-title { font-size: 32rpx; font-weight: 600; color: #1a1a1a; }
.chat__bar-elder { font-size: 24rpx; color: #8a8f99; margin-left: 8rpx; }
.chat__bar-left, .chat__bar-right { display: flex; align-items: center; width: 180rpx; }
.chat__bar-right { justify-content: flex-end; font-size: 22rpx; color: #3a7dff; }
.chat__stream { flex: 1; margin-top: 96rpx; margin-bottom: 220rpx; padding: 24rpx; }
.empty { display: flex; flex-direction: column; align-items: center; padding: 120rpx 24rpx; }
.empty__logo { width: 120rpx; height: 120rpx; border-radius: 50%; background: linear-gradient(135deg, #3a7dff, #5b9cff); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 40rpx; font-weight: 600; }
.empty__hello { font-size: 32rpx; font-weight: 500; margin: 32rpx 0 48rpx; }
.empty__grid { display: flex; flex-wrap: wrap; gap: 16rpx; }
.empty__card { width: 320rpx; padding: 24rpx; background: #fff; border-radius: 16rpx; font-size: 26rpx; color: #3a7dff; border: 1rpx solid #e8efff; }
.msg { display: flex; margin: 24rpx 0; }
.msg--user { justify-content: flex-end; }
.msg--assistant { justify-content: flex-start; }
.msg__avatar { width: 64rpx; height: 64rpx; border-radius: 50%; background: linear-gradient(135deg, #3a7dff, #5b9cff); color: #fff; font-size: 22rpx; display: flex; align-items: center; justify-content: center; margin-right: 16rpx; flex-shrink: 0; }
.msg__body { max-width: 78%; }
.msg__bubble { padding: 20rpx 24rpx; border-radius: 20rpx; font-size: 28rpx; line-height: 1.7; word-break: break-all; }
.msg--user .msg__bubble { background: linear-gradient(135deg, #3a7dff, #5b9cff); color: #fff; border-bottom-right-radius: 4rpx; }
.msg__bubble--ai { background: #fff; color: #1a1a1a; border-bottom-left-radius: 4rpx; }
.msg__cursor { color: #3a7dff; animation: blink 1s infinite; }
@keyframes blink { 50% { opacity: 0; } }
.msg__citations { display: flex; flex-wrap: wrap; gap: 12rpx; margin-top: 12rpx; }
.msg__cite { font-size: 22rpx; color: #3a7dff; background: #eef3ff; padding: 8rpx 16rpx; border-radius: 12rpx; }
.msg__cite-detail { font-size: 22rpx; color: #8a8f99; background: #fff; padding: 12rpx; border-radius: 12rpx; margin-top: 8rpx; }
.msg__disclaimer { font-size: 20rpx; color: #b0b5bd; margin-top: 12rpx; }
.msg__ops { display: flex; gap: 32rpx; margin-top: 12rpx; font-size: 22rpx; color: #8a8f99; }
.chat__error { background: #fff2f0; color: #ff4d4f; padding: 16rpx; border-radius: 12rpx; font-size: 24rpx; margin: 16rpx 0; }
.chat__input { position: fixed; bottom: 0; left: 0; right: 0; background: #fff; border-top: 1rpx solid #eef1f6; padding: 16rpx 24rpx 24rpx; z-index: 10; }
.voice-btn { height: 88rpx; border-radius: 44rpx; background: linear-gradient(135deg, #3a7dff, #5b9cff); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 30rpx; font-weight: 500; transition: transform .15s ease, background .15s ease; }
.voice-btn--recording { background: linear-gradient(135deg, #ff4d4f, #ff7875); transform: scale(.98); }
.text-input-row { display: flex; align-items: flex-end; gap: 16rpx; }
.text-input { flex: 1; min-height: 72rpx; max-height: 200rpx; background: #f5f7fa; border-radius: 16rpx; padding: 16rpx; font-size: 28rpx; }
.send-btn { padding: 18rpx 32rpx; border-radius: 16rpx; background: #d9d9d9; color: #fff; font-size: 28rpx; }
.send-btn--on { background: linear-gradient(135deg, #3a7dff, #5b9cff); }
.input-mode { text-align: center; font-size: 22rpx; color: #8a8f99; margin-top: 12rpx; }
</style>
