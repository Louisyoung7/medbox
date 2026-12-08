package com.medbox.server.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medbox.server.ai.LlmCredentials;
import com.medbox.server.common.exception.BizAssert;
import com.medbox.server.common.exception.BizException;
import com.medbox.server.common.exception.ErrorCode;
import com.medbox.server.common.security.Permission;
import com.medbox.server.config.AiInsightProperties;
import com.medbox.server.domain.LlmConfig;
import com.medbox.server.dto.ai.TranscribeResponse;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.multipart.MultipartFile;

/**
 * 语音转文字：把录音发给 BYOK 服务商的 {@code /audio/transcriptions} 端点。
 * 音频不落库、不缓存，响应只回纯文本；日志只记 elderId / 字节数，不打印内容。
 */
@Service
public class AiTranscribeService {

    private static final Logger log = LoggerFactory.getLogger(AiTranscribeService.class);
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final List<String> ALLOWED_SUFFIXES = List.of("mp3", "wav", "m4a", "ogg", "webm", "aac");

    private final AccessService accessService;
    private final LlmConfigService configService;
    private final AiInsightProperties props;
    private final RestClient restClient;

    public AiTranscribeService(AccessService accessService, LlmConfigService configService,
                               AiInsightProperties props) {
        this.accessService = accessService;
        this.configService = configService;
        this.props = props;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofMillis(props.getTranscribe().getTimeoutMs()));
        factory.setReadTimeout(Duration.ofMillis(props.getTranscribe().getTimeoutMs()));
        this.restClient = RestClient.builder().requestFactory(factory).build();
    }

    public TranscribeResponse transcribe(String elderId, MultipartFile file) {
        BizAssert.notBlank(elderId, "elderId 不能为空");
        BizAssert.badRequestIf(file == null || file.isEmpty(), "音频文件不能为空");
        BizAssert.badRequestIf(file.getSize() > props.getTranscribe().getMaxBytes(),
                "音频文件不得超过 10MB");
        String original = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().toLowerCase(Locale.ROOT);
        String suffix = original.contains(".") ? original.substring(original.lastIndexOf('.') + 1) : "";
        BizAssert.badRequestIf(!ALLOWED_SUFFIXES.contains(suffix), "仅支持 mp3 / wav / m4a / ogg 音频");

        accessService.require(elderId, Permission.AI_INSIGHT);
        LlmConfig config = configService.findRaw(elderId);
        LlmCredentials cred = configService.credentialsOf(config);

        try {
            ByteArrayResource audio = new ByteArrayResource(file.getBytes()) {
                @Override
                public String getFilename() {
                    return "voice." + suffix;
                }
            };
            MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
            body.add("model", props.getTranscribe().getModel());
            body.add("file", audio);

            String json = restClient.post()
                    .uri(trimBase(cred.baseUrl()) + "/audio/transcriptions")
                    .headers(h -> h.setBearerAuth(cred.apiKey()))
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .body(body)
                    .retrieve()
                    .body(String.class);
            JsonNode node = MAPPER.readTree(json == null ? "{}" : json);
            String text = node.path("text").asText("").trim();
            BizAssert.isTrue(!text.isEmpty(), ErrorCode.AI_UNAVAILABLE, "未识别到语音内容");
            return new TranscribeResponse(text);
        } catch (BizException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("语音转写失败 elderId={} bytes={}：{}", elderId, file.getSize(), ex.getMessage());
            throw BizException.of(ErrorCode.AI_UNAVAILABLE, "语音转写暂不可用，请稍后再试");
        }
    }

    private String trimBase(String baseUrl) {
        return baseUrl == null ? "" : baseUrl.replaceAll("/+$", "");
    }
}
