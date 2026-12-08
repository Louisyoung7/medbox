package com.medbox.server.ai;

import com.medbox.server.config.AiInsightProperties;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * AI 问答的本地结构化上下文装配：包装 {@link InsightContextBuilder} 的全维度取数
 * （依从性 / 环境 / 趋势 / 用药安全），供问答 prompt 使用。
 *
 * <p>药品信息以 {@code medicine.description} 为唯一事实源（spec 06 §2）；联网搜索结果
 * 由 {@code AiChatService} 另行注入，不在这里拼装。
 */
@Component
public class ChatContextBuilder {

    private final InsightContextBuilder delegate;
    private final AiInsightProperties props;

    public ChatContextBuilder(InsightContextBuilder delegate, AiInsightProperties props) {
        this.delegate = delegate;
        this.props = props;
    }

    /** 默认时间窗：最近 14 天（UTC）。 */
    public OffsetDateTime defaultFrom(OffsetDateTime to) {
        return to.minusDays(14);
    }

    /** 构建全维度上下文。 */
    public ChatContext build(String elderId, OffsetDateTime from, OffsetDateTime to) {
        InsightContextBuilder.InsightContext ctx =
                delegate.build(elderId, InsightType.COMPREHENSIVE, from, to);
        return new ChatContext(ctx.text(), ctx.citations(), ctx.empty());
    }

    public int maxRecords() {
        return props.getMaxRecords();
    }

    public record ChatContext(String text, List<String> citations, boolean empty) {}
}
