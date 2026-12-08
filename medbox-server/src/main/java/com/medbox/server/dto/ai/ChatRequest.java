package com.medbox.server.dto.ai;

import java.time.OffsetDateTime;
import java.util.List;

/** AI 问答请求：单轮问题 + 客户端携带的最近对话历史（不落库）。 */
public record ChatRequest(
        String elderId,
        String question,
        List<String> medicineIds,
        ChatRange range,
        List<ChatMessage> history) {

    /** 问答时间范围（UTC），缺省由后端按最近 14 天兜底。 */
    public record ChatRange(OffsetDateTime from, OffsetDateTime to) {}

    /** 对话历史条目：role ∈ {user, assistant}。 */
    public record ChatMessage(String role, String content) {}
}
