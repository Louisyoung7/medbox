<template>
  <view class="md">
    <block v-for="(node, i) in nodes" :key="i">
      <view v-if="node.type === 'h'" class="md__h">{{ node.text }}</view>
      <view v-else-if="node.type === 'li'" class="md__li">· {{ node.text }}</view>
      <view v-else-if="node.type === 'code'" class="md__code">{{ node.text }}</view>
      <view v-else class="md__p">{{ node.text }}</view>
    </block>
  </view>
</template>

<script>
/**
 * 安全 Markdown 子集渲染：标题 / 列表 / 加粗 / 行内代码 / 段落。
 * 不使用 v-html（App-PLUS 端不支持且不安全）；只输出结构化节点，杜绝 script/iframe/图片外链。
 */
function inline(text) {
  return String(text || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/\[(.+?)\]\(.+?\)/g, '$1')
}

export function parseMarkdown(source) {
  const lines = String(source || '').split('\n')
  const nodes = []
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    if (/^#{1,6}\s/.test(line)) {
      nodes.push({ type: 'h', text: inline(line.replace(/^#{1,6}\s/, '')) })
    } else if (/^[-*]\s+/.test(line)) {
      nodes.push({ type: 'li', text: inline(line.replace(/^[-*]\s+/, '')) })
    } else if (/^```/.test(line)) {
      nodes.push({ type: 'code', text: inline(line.replace(/^```/, '')) })
    } else {
      nodes.push({ type: 'p', text: inline(line) })
    }
  }
  return nodes
}

export default {
  name: 'MarkdownView',
  props: {
    content: { type: String, default: '' },
  },
  computed: {
    nodes() {
      return parseMarkdown(this.content)
    },
  },
}
</script>

<style scoped>
.md { line-height: 1.7; font-size: 28rpx; color: #1a1a1a; }
.md__h { font-size: 32rpx; font-weight: 600; margin: 12rpx 0 8rpx; }
.md__li { padding-left: 16rpx; margin: 4rpx 0; }
.md__code { font-family: monospace; background: #f2f4f8; padding: 6rpx 12rpx; border-radius: 8rpx; margin: 6rpx 0; }
.md__p { margin: 6rpx 0; }
</style>
