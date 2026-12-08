<template>
  <view class="chart-card">
    <view class="chart-card__title">{{ title }}</view>
    <view class="chart-card__bars">
      <view v-for="(p, i) in points" :key="i" class="chart-card__row">
        <text class="chart-card__x">{{ p.x }}</text>
        <view class="chart-card__track">
          <view class="chart-card__fill" :style="{ width: pct(p.y) + '%' }"></view>
        </view>
        <text class="chart-card__y">{{ p.y }}</text>
      </view>
    </view>
  </view>
</template>

<script>
/** 图表卡片：把后端 charts[] 渲染为条形图（自绘 view，不依赖第三方库、不渲染 HTML）。 */
export default {
  name: 'ChatChartCard',
  props: {
    spec: { type: Object, default: () => ({}) },
  },
  computed: {
    title() {
      return this.spec && this.spec.title ? this.spec.title : '趋势'
    },
    points() {
      const series = this.spec && Array.isArray(this.spec.series) ? this.spec.series : []
      if (!series.length || !Array.isArray(series[0].points)) return []
      return series[0].points.slice(0, 14)
    },
  },
  methods: {
    pct(y) {
      const nums = this.points.map((p) => Number(p.y) || 0)
      const max = Math.max(1, ...nums)
      return Math.round(((Number(y) || 0) / max) * 100)
    },
  },
}
</script>

<style scoped>
.chart-card { background: #fff; border: 1rpx solid #eef1f6; border-radius: 16rpx; padding: 20rpx; margin: 12rpx 0; }
.chart-card__title { font-size: 26rpx; font-weight: 500; color: #1a1a1a; margin-bottom: 12rpx; }
.chart-card__row { display: flex; align-items: center; margin: 8rpx 0; }
.chart-card__x { width: 150rpx; font-size: 22rpx; color: #8a8f99; }
.chart-card__track { flex: 1; height: 16rpx; background: #eef3ff; border-radius: 8rpx; margin: 0 12rpx; overflow: hidden; }
.chart-card__fill { height: 100%; background: linear-gradient(90deg, #3a7dff, #5b9cff); border-radius: 8rpx; }
.chart-card__y { width: 50rpx; text-align: right; font-size: 22rpx; color: #3a7dff; }
</style>
