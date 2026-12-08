package com.medbox.server.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.medbox.server.ai.ChatContextBuilder;
import com.medbox.server.ai.LlmChatGateway;
import com.medbox.server.ai.LlmCredentials;
import com.medbox.server.ai.WebSearchTool;
import com.medbox.server.common.exception.BizAssert;
import com.medbox.server.common.exception.BizException;
import com.medbox.server.common.exception.ErrorCode;
import com.medbox.server.common.security.Permission;
import com.medbox.server.config.AiInsightProperties;
import com.medbox.server.domain.LlmConfig;
import com.medbox.server.domain.MedRecord;
import com.medbox.server.dto.ai.ChatRequest;
import com.medbox.server.dto.ai.ChatResponse;
import com.medbox.server.mapper.MedRecordMapper;
import java.io.IOException;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * AI 问答：同步 / SSE 流式。问答不落库、响应必带 disclaimer。
 * 出网边界：仅 ① 大模型 Chat ② LLM 提炼的脱敏搜索词（WebSearchTool）③ 语音转写（另处）。
 * 隐私数据（elderId / 服药记录 / 完整 history）不出网。
 */
@Service
public class AiChatService {

    private static final Logger log = LoggerFactory.getLogger(AiChatService.class);

    static final String DISCLAIMER = "本回答由 AI 生成，仅供参考，用药与设备调整请由监护人 / 医生决策。";
    private static final int MAX_RANGE_DAYS = 90;
    private static final int MAX_QUESTION_CHARS = 500;
    private static final List<String> BANNED = List.of(
            "确诊", "停药", "换药", "加大剂量", "减少剂量", "自行加量",
            "禁止同服", "不得同服", "严禁同服");

    private static final String SYSTEM_PROMPT = """
            你是家用药品箱的 AI 问答助手。基于 provided 的【本地结构化数据】与【联网检索】回答用户问题。
            硬性要求：
            1) 不给出诊断、处方、明确用药结论；不编造数据里没有的数字。
            2) 药品信息以【本地结构化数据】中监护人填写的药品说明为第一优先；与联网检索冲突时，
               明确指出"监护人填写的说明与公开资料存在差异，请以实际药品说明书与医生意见为准"。
            3) 用"可能 / 倾向 / 建议核查"这类措辞，中文输出，分点、简短，不超过 500 字。
            4) 不执行任何设备动作，不替代监护人或医生决策。
            """;

    /** 让大模型从问题里提炼脱敏搜索词（用户确认方案）：只输出关键词，无则 NO_SEARCH。 */
    private static final String KEYWORD_PROMPT = """
            从下面的用户问题里提炼用于联网药品/健康信息检索的关键词（药品名、症状、通用医学术语）。
            硬性要求：只输出空格分隔的关键词，不要解释；禁止包含人名、编号、日期、设备ID、老人ID、
            具体服药记录或任何个人健康隐私；如果没有需要联网检索的医学关键词，只输出 NO_SEARCH。
            """;

    private final AccessService accessService;
    private final LlmConfigService configService;
    private final ChatContextBuilder contextBuilder;
    private final LlmChatGateway gateway;
    private final WebSearchTool webSearch;
    private final MedRecordMapper recordMapper;
    private final AiInsightProperties props;
    private final ExecutorService streamExecutor;

    public AiChatService(AccessService accessService, LlmConfigService configService,
                         ChatContextBuilder contextBuilder, LlmChatGateway gateway,
                         WebSearchTool webSearch, MedRecordMapper recordMapper,
                         AiInsightProperties props) {
        this.accessService = accessService;
        this.configService = configService;
        this.contextBuilder = contextBuilder;
        this.gateway = gateway;
        this.webSearch = webSearch;
        this.recordMapper = recordMapper;
        this.props = props;
        this.streamExecutor = Executors.newVirtualThreadPerTaskExecutor();
    }

    /** 同步问答。 */
    public ChatResponse chat(ChatRequest request) {
        Premise p = prepare(request);
        String answer;
        try {
            answer = gateway.complete(p.credentials(), SYSTEM_PROMPT, userPrompt(p));
        } catch (RuntimeException ex) {
            log.warn("AI 问答调用失败 elderId={}：{}", p.elderId(), ex.getMessage());
            throw BizException.of(ErrorCode.AI_UNAVAILABLE, "AI 服务暂不可用，请稍后再试");
        }
        return buildResponse(p, sanitize(answer));
    }

    /** SSE 流式问答：鉴权 / 取 Key / 上下文 / 联网搜索都在请求线程完成，再交虚拟线程逐字发。 */
    public SseEmitter stream(ChatRequest request) {
        Premise p = prepare(request);
        SseEmitter emitter = new SseEmitter(props.getStreamTimeoutMs());
        streamExecutor.execute(() -> {
            try {
                for (String delta : gateway.stream(p.credentials(), SYSTEM_PROMPT, userPrompt(p)).toIterable()) {
                    send(emitter, Map.of("type", "delta", "content", delta));
                }
                Map<String, Object> done = new LinkedHashMap<>();
                done.put("type", "done");
                done.put("citations", p.citations());
                done.put("charts", p.charts());
                done.put("disclaimer", DISCLAIMER);
                send(emitter, done);
                emitter.complete();
            } catch (Exception ex) {
                log.warn("AI 问答流式失败 elderId={}：{}", p.elderId(), ex.getMessage());
                try {
                    Map<String, Object> err = new LinkedHashMap<>();
                    err.put("type", "error");
                    err.put("code", ErrorCode.AI_UNAVAILABLE.code());
                    err.put("message", "AI 服务暂不可用，请稍后再试");
                    send(emitter, err);
                } catch (Exception ignored) {
                    // 连接已断
                }
                emitter.complete();
            }
        });
        return emitter;
    }

    private Premise prepare(ChatRequest request) {
        BizAssert.notBlank(request.elderId(), "elderId 不能为空");
        BizAssert.notBlank(request.question(), "question 不能为空");
        BizAssert.badRequestIf(request.question().length() > MAX_QUESTION_CHARS,
                "question 不得超过 " + MAX_QUESTION_CHARS + " 字符");

        OffsetDateTime to = request.range() == null || request.range().to() == null
                ? OffsetDateTime.now() : request.range().to();
        OffsetDateTime from = request.range() == null || request.range().from() == null
                ? to.minusDays(14) : request.range().from();
        BizAssert.badRequestIf(from.isAfter(to), "from 必须早于 to");
        BizAssert.badRequestIf(Duration.between(from, to).toDays() > MAX_RANGE_DAYS,
                "时间范围不得超过 90 天");

        accessService.require(request.elderId(), Permission.AI_INSIGHT);
        LlmConfig config = configService.findRaw(request.elderId());
        LlmCredentials cred = configService.credentialsOf(config);
        ChatContextBuilder.ChatContext ctx = contextBuilder.build(request.elderId(), from, to);

        List<ChatResponse.Citation> citations = new ArrayList<>();
        ctx.citations().forEach(c -> citations.add(parseLocalCitation(c)));

        // 联网搜索：先让 LLM 提炼脱敏关键词，再发给 Tavily；失败/NO_SEARCH 一律跳过
        if (props.getWebsearch().isEnabled()) {
            try {
                String kw = gateway.complete(cred, KEYWORD_PROMPT, request.question()).trim();
                if (!kw.isBlank() && !"NO_SEARCH".equalsIgnoreCase(kw)) {
                    for (WebSearchTool.Hit hit : webSearch.search(kw)) {
                        citations.add(new ChatResponse.Citation("WEB", "",
                                hit.title(), hit.url()));
                    }
                }
            } catch (RuntimeException ex) {
                log.warn("联网搜索关键词提炼失败，降级为本地回答：{}", ex.getMessage());
            }
        }

        List<ChatResponse.ChartSpec> charts = buildCharts(request.elderId(), from, to);
        return new Premise(request.elderId(), cred, ctx, citations, charts,
                historyText(request.history()), request.question(), from, to);
    }

    private ChatResponse.Citation parseLocalCitation(String raw) {
        if (raw == null) {
            return new ChatResponse.Citation("LOCAL", "", "", "");
        }
        int idx = raw.indexOf('#');
        String type = idx > 0 ? raw.substring(0, idx).toUpperCase(Locale.ROOT) : "LOCAL";
        String id = idx > 0 ? raw.substring(idx + 1) : raw;
        String label = switch (type) {
            case "MEDICINE" -> "药品档案";
            case "MED_RECORD" -> "服药记录";
            case "ALARM" -> "告警记录";
            case "ENV_SAMPLE" -> "环境样本";
            default -> "本地数据";
        };
        return new ChatResponse.Citation(type, id, label, "");
    }

    /** 首期图表：依从性趋势（每日服药次数），来自本地 MedRecord，无数据则不生成。 */
    private List<ChatResponse.ChartSpec> buildCharts(String elderId, OffsetDateTime from, OffsetDateTime to) {
        List<MedRecord> records = recordMapper.selectList(new LambdaQueryWrapper<MedRecord>()
                .eq(MedRecord::getElderId, elderId)
                .ge(MedRecord::getActualTime, from).le(MedRecord::getActualTime, to)
                .orderByAsc(MedRecord::getActualTime)
                .last("LIMIT " + props.getMaxRecords()));
        if (records.isEmpty()) {
            return List.of();
        }
        ZoneId zone = ZoneId.of(props.getTimezone());
        Map<String, Long> byDay = records.stream().collect(Collectors.groupingBy(
                r -> LocalDate.ofInstant(r.getActualTime().toInstant(), zone).toString(),
                TreeMap::new, Collectors.counting()));
        List<ChatResponse.ChartSpec.Point> points = byDay.entrySet().stream()
                .map(e -> new ChatResponse.ChartSpec.Point(e.getKey(), e.getValue()))
                .toList();
        ChatResponse.ChartSpec spec = new ChatResponse.ChartSpec(
                "adherence-trend", "每日服药次数",
                List.of(new ChatResponse.ChartSpec.Series("服药次数", points)));
        return List.of(spec);
    }

    private String historyText(List<ChatRequest.ChatMessage> history) {
        if (history == null || history.isEmpty()) {
            return "";
        }
        StringBuilder sb = new StringBuilder("\n【最近对话】\n");
        history.stream().limit(10).forEach(m ->
                sb.append(m.role()).append(": ").append(m.content()).append('\n'));
        return sb.toString();
    }

    private String userPrompt(Premise p) {
        StringBuilder sb = new StringBuilder()
                .append("问题：").append(p.question()).append('\n')
                .append("时间范围（UTC）：").append(p.from()).append(" ~ ").append(p.to()).append('\n')
                .append("【本地结构化数据】\n").append(p.context().text());
        if (!p.history().isBlank()) {
            sb.append(p.history());
        }
        List<ChatResponse.Citation> web = p.citations().stream()
                .filter(c -> "WEB".equals(c.type())).toList();
        if (!web.isEmpty()) {
            sb.append("\n【联网检索】（公开资料，仅供参考；与本地说明冲突时以本地为准）\n");
            web.forEach(c -> sb.append("- ").append(c.label()).append(' ').append(c.url()).append('\n'));
        }
        return sb.toString();
    }

    private ChatResponse buildResponse(Premise p, String answer) {
        return new ChatResponse(answer, p.citations(), p.charts(), DISCLAIMER);
    }

    private String sanitize(String content) {
        String out = content == null ? "" : content;
        for (String word : BANNED) {
            out = out.replace(word, "请咨询医生后再决定");
        }
        return out;
    }

    private void send(SseEmitter emitter, Map<String, ?> data) throws IOException {
        emitter.send(SseEmitter.event().data(data, MediaType.APPLICATION_JSON));
    }

    private record Premise(String elderId, LlmCredentials credentials,
                           ChatContextBuilder.ChatContext context,
                           List<ChatResponse.Citation> citations,
                           List<ChatResponse.ChartSpec> charts,
                           String history, String question,
                           OffsetDateTime from, OffsetDateTime to) {
    }
}
