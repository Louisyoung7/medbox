package com.medbox.server.ai;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.medbox.server.config.AiInsightProperties;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * 联网搜索工具：把问题的"脱敏关键词"发给公网搜索 API，只取 Top-N 结构化结果。
 *
 * <p>安全边界（见 spec 11 §6.1）：入参 {@code keyword} 必须是上游用大模型提炼过的脱敏词，
 * 不含 elderId / 身份 / 设备 ID / 服药记录 / 完整 history。本类不再做二次内容推断，
 * 只做长度上限与空白清洗。搜索失败一律降级为空结果（不抛异常、不阻塞问答）。
 */
@Component
public class WebSearchTool {

    private static final Logger log = LoggerFactory.getLogger(WebSearchTool.class);
    private static final int MAX_KEYWORD_CHARS = 120;

    private final AiInsightProperties props;
    private final RestClient rest;

    public WebSearchTool(AiInsightProperties props) {
        this.props = props;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Math.toIntExact(props.getWebsearch().getTimeoutMs()));
        factory.setReadTimeout(Math.toIntExact(props.getWebsearch().getTimeoutMs()));
        this.rest = RestClient.builder()
                .baseUrl(props.getWebsearch().getBaseUrl())
                .defaultHeader(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                .requestFactory(factory)
                .build();
    }

    /** 搜索结果条目：标题 / 摘要 / 来源 URL。 */
    public record Hit(String title, String content, String url) {}

    /**
     * 按关键词搜索，返回 Top-N；任何异常都记录 warn 并返回空列表（降级为本地回答）。
     */
    public List<Hit> search(String keyword) {
        AiInsightProperties.WebSearch w = props.getWebsearch();
        if (!w.isEnabled() || keyword == null || keyword.isBlank()) {
            return List.of();
        }
        String kw = keyword.trim();
        if (kw.length() > MAX_KEYWORD_CHARS) {
            kw = kw.substring(0, MAX_KEYWORD_CHARS);
        }
        try {
            TavilyResponse resp = rest.post()
                    .uri("/search")
                    .body(Map.of(
                            "api_key", w.getApiKey() == null ? "" : w.getApiKey(),
                            "query", kw,
                            "search_depth", "basic",
                            "max_results", w.getTopN()))
                    .retrieve()
                    .body(TavilyResponse.class);
            if (resp == null || resp.results() == null) {
                return List.of();
            }
            return resp.results().stream()
                    .filter(Objects::nonNull)
                    .filter(r -> r.title() != null || r.content() != null)
                    .limit(w.getTopN())
                    .map(r -> new Hit(
                            safe(r.title()),
                            safe(r.content()),
                            r.url() == null ? "" : r.url()))
                    .toList();
        } catch (RuntimeException ex) {
            log.warn("联网搜索失败（降级为本地回答）：{}", ex.getMessage());
            return List.of();
        }
    }

    private static String safe(String s) {
        if (s == null) {
            return "";
        }
        return s.length() > 600 ? s.substring(0, 600) + "…" : s;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record TavilyResponse(List<TavilyResult> results) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record TavilyResult(String title, String content, String url) {}
}
