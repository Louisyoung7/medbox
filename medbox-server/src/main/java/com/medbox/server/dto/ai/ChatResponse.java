package com.medbox.server.dto.ai;

import java.util.List;

/** AI 问答响应：自然语言答案 + 引用 + 图表 + 免责声明。 */
public record ChatResponse(
        String answer,
        List<Citation> citations,
        List<ChartSpec> charts,
        String disclaimer) {

    /** 引用来源：本地结构化数据（type=MEDICINE/RECORD/ALARM/ENV）或联网搜索（type=WEB）。 */
    public record Citation(String type, String id, String label, String url) {}

    /** 图表规格：type ∈ {adherence-trend, env-trend, alarm-distribution}。 */
    public record ChartSpec(String type, String title, List<Series> series) {
        public record Series(String name, List<Point> points) {}
        public record Point(String x, Number y) {}
    }
}
