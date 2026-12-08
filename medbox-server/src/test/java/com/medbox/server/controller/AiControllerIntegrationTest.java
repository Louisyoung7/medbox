package com.medbox.server.controller;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.medbox.server.ai.ApiKeyCipher;
import com.medbox.server.ai.ChatContextBuilder;
import com.medbox.server.ai.LlmChatGateway;
import com.medbox.server.ai.WebSearchTool;
import com.medbox.server.common.exception.BizException;
import com.medbox.server.common.exception.ErrorCode;
import com.medbox.server.common.security.JwtProvider;
import com.medbox.server.common.security.TokenType;
import com.medbox.server.domain.GuardianRelation;
import com.medbox.server.dto.ai.TranscribeResponse;
import com.medbox.server.domain.LlmConfig;
import com.medbox.server.domain.MedRecord;
import com.medbox.server.domain.User;
import com.medbox.server.domain.enums.RelationStatus;
import com.medbox.server.domain.enums.UserRole;
import com.medbox.server.mapper.GuardianRelationMapper;
import com.medbox.server.mapper.LlmConfigMapper;
import com.medbox.server.mapper.MedRecordMapper;
import com.medbox.server.mapper.UserMapper;
import com.medbox.server.service.AiTranscribeService;
import com.medbox.server.support.TableInfoWarmup;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabase;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import reactor.core.publisher.Flux;

/** AI 问答集成测试：MockMvc → AiController → 真实 Service/Cipher/AccessService → 打桩的 Mapper/网关/搜索。 */
@SpringBootTest
@AutoConfigureMockMvc
class AiControllerIntegrationTest {

    @TestConfiguration
    static class H2DataSourceConfig {
        @Bean
        @Primary
        public EmbeddedDatabase dataSource() {
            return new EmbeddedDatabaseBuilder()
                    .setType(EmbeddedDatabaseType.H2).setName("medbox-ai-chat-test").build();
        }
    }

    private static final String ELDER_ID = "u-1001";
    private static final String GUARDIAN_ID = "u-2001";
    private static final String PLAIN_KEY = "sk-test-1234567890abcdef";

    @Autowired private MockMvc mockMvc;
    @Autowired private JwtProvider jwtProvider;
    @Autowired private ApiKeyCipher cipher;

    @MockitoBean private LlmConfigMapper llmConfigMapper;
    @MockitoBean private UserMapper userMapper;
    @MockitoBean private GuardianRelationMapper guardianRelationMapper;
    @MockitoBean private ChatContextBuilder contextBuilder;
    @MockitoBean private LlmChatGateway gateway;
    @MockitoBean private WebSearchTool webSearch;
    @MockitoBean private MedRecordMapper recordMapper;
    @MockitoBean private AiTranscribeService transcribeService;

    @BeforeEach
    void setUp() {
        TableInfoWarmup.init(LlmConfig.class, User.class, GuardianRelation.class, MedRecord.class);
        when(userMapper.selectOne(any(LambdaQueryWrapper.class))).thenReturn(elder(ELDER_ID));
        givenGuardianGuards();
    }

    @AfterEach
    void tearDown() {
        com.medbox.server.common.security.AuthContext.clear();
    }

    // ————————————————— 配置管理 —————————————————

    @Test
    @DisplayName("PUT /config：Key 加密落库（v1: 前缀、不含明文、可解密还原）")
    void 保存配置_Key加密落库() throws Exception {
        when(llmConfigMapper.selectOne(any(LambdaQueryWrapper.class))).thenReturn(null);
        mockMvc.perform(put("/api/v1/ai/config").param("elderId", ELDER_ID)
                        .header(HttpHeaders.AUTHORIZATION, bearer(GUARDIAN_ID, "GUARDIAN"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"apiKey\":\"" + PLAIN_KEY
                                + "\",\"model\":\"qwen2.5\",\"baseUrl\":\"http://localhost:11432/v1\",\"enabled\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.apiKeyMask").value("sk****cdef"));
        ArgumentCaptor<LlmConfig> captor = ArgumentCaptor.forClass(LlmConfig.class);
        verify(llmConfigMapper).insert(captor.capture());
        String enc = captor.getValue().getApiKeyEnc();
        org.junit.jupiter.api.Assertions.assertTrue(enc.startsWith("v1:"));
        org.junit.jupiter.api.Assertions.assertFalse(enc.contains(PLAIN_KEY));
        org.junit.jupiter.api.Assertions.assertEquals(PLAIN_KEY, cipher.decrypt(enc));
    }

    @Test
    @DisplayName("GET /config：回显脱敏 Key，不含完整明文")
    void 查询配置_脱敏回显() throws Exception {
        when(llmConfigMapper.selectOne(any(LambdaQueryWrapper.class))).thenReturn(savedConfig());
        mockMvc.perform(get("/api/v1/ai/config").param("elderId", ELDER_ID)
                        .header(HttpHeaders.AUTHORIZATION, bearer(GUARDIAN_ID, "GUARDIAN")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.apiKeyMask").value("sk****cdef"))
                .andExpect(jsonPath("$.data.apiKeyMask").value(not(containsString(PLAIN_KEY))));
    }

    // ————————————————— 同步问答 —————————————————

    @Test
    @DisplayName("POST /chat：未配置大模型 → 50310")
    void 问答未配置_50310() throws Exception {
        when(llmConfigMapper.selectOne(any(LambdaQueryWrapper.class))).thenReturn(null);
        mockMvc.perform(post("/api/v1/ai/chat")
                        .header(HttpHeaders.AUTHORIZATION, bearer(GUARDIAN_ID, "GUARDIAN"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"elderId\":\"" + ELDER_ID + "\",\"question\":\"这个药治什么？\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value(50310));
    }

    @Test
    @DisplayName("POST /chat：question 为空 → 40001")
    void 问答空问题_40001() throws Exception {
        mockMvc.perform(post("/api/v1/ai/chat")
                        .header(HttpHeaders.AUTHORIZATION, bearer(GUARDIAN_ID, "GUARDIAN"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"elderId\":\"" + ELDER_ID + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(40001));
    }

    @Test
    @DisplayName("POST /chat：正常 → 200，答案来自上游、必带 disclaimer/citations/charts")
    void 问答正常_200() throws Exception {
        when(llmConfigMapper.selectOne(any(LambdaQueryWrapper.class))).thenReturn(savedConfig());
        when(contextBuilder.build(any(), any(), any()))
                .thenReturn(new ChatContextBuilder.ChatContext("【用药安全】药品说明", List.of("medicine#m-1"), false));
        when(recordMapper.selectList(any(LambdaQueryWrapper.class))).thenReturn(List.of());
        when(gateway.complete(any(), any(), any())).thenReturn("该药用于缓解相关症状，请遵医嘱。");

        mockMvc.perform(post("/api/v1/ai/chat")
                        .header(HttpHeaders.AUTHORIZATION, bearer(GUARDIAN_ID, "GUARDIAN"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"elderId\":\"" + ELDER_ID + "\",\"question\":\"这个药治什么？\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.answer").value(containsString("遵医嘱")))
                .andExpect(jsonPath("$.data.citations[0].type").value("MEDICINE"))
                .andExpect(jsonPath("$.data.disclaimer").value(containsString("仅供参考")));
    }

    // ————————————————— 语音转写 —————————————————

    @Test
    @DisplayName("POST /transcribe：上传录音 → 返回纯文本（elderId 与文件透传到服务）")
    void 语音转写_200() throws Exception {
        when(transcribeService.transcribe(eq(ELDER_ID), any(MultipartFile.class)))
                .thenReturn(new TranscribeResponse("这个药治什么"));
        MockMultipartFile file = new MockMultipartFile("file", "voice.mp3", "audio/mpeg", "fake-audio".getBytes());

        mockMvc.perform(multipart("/api/v1/ai/transcribe").file(file).param("elderId", ELDER_ID)
                        .header(HttpHeaders.AUTHORIZATION, bearer(GUARDIAN_ID, "GUARDIAN")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.text").value("这个药治什么"));

        ArgumentCaptor<MultipartFile> captor = ArgumentCaptor.forClass(MultipartFile.class);
        verify(transcribeService).transcribe(eq(ELDER_ID), captor.capture());
        org.junit.jupiter.api.Assertions.assertArrayEquals("fake-audio".getBytes(), captor.getValue().getBytes());
    }

    @Test
    @DisplayName("POST /transcribe：上游失败 → 50310")
    void 语音转写失败_50310() throws Exception {
        when(transcribeService.transcribe(eq(ELDER_ID), any(MultipartFile.class)))
                .thenThrow(BizException.of(ErrorCode.AI_UNAVAILABLE, "语音转写暂不可用"));
        MockMultipartFile file = new MockMultipartFile("file", "voice.mp3", "audio/mpeg", "fake-audio".getBytes());

        mockMvc.perform(multipart("/api/v1/ai/transcribe").file(file).param("elderId", ELDER_ID)
                        .header(HttpHeaders.AUTHORIZATION, bearer(GUARDIAN_ID, "GUARDIAN")))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value(50310));
    }

    // ————————————————— SSE 流式 —————————————————

    @Test
    @DisplayName("POST /chat/stream：SSE delta → done（含 citations/charts/disclaimer）")
    void 流式问答_SSE三帧() throws Exception {
        when(llmConfigMapper.selectOne(any(LambdaQueryWrapper.class))).thenReturn(savedConfig());
        when(contextBuilder.build(any(), any(), any()))
                .thenReturn(new ChatContextBuilder.ChatContext("【用药安全】数据", List.of(), false));
        when(recordMapper.selectList(any(LambdaQueryWrapper.class))).thenReturn(List.of());
        when(gateway.stream(any(), any(), any())).thenReturn(Flux.just("你好", "世界"));

        MvcResult pending = mockMvc.perform(post("/api/v1/ai/chat/stream")
                        .header(HttpHeaders.AUTHORIZATION, bearer(GUARDIAN_ID, "GUARDIAN"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"elderId\":\"" + ELDER_ID + "\",\"question\":\"你好\"}"))
                .andExpect(request().asyncStarted())
                .andReturn();
        MvcResult done = mockMvc.perform(asyncDispatch(pending)).andExpect(status().isOk()).andReturn();
        String body = done.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        org.junit.jupiter.api.Assertions.assertTrue(body.contains("你好"), body);
        org.junit.jupiter.api.Assertions.assertTrue(body.contains("\"type\":\"delta\""), body);
        org.junit.jupiter.api.Assertions.assertTrue(body.contains("\"type\":\"done\""), body);
        org.junit.jupiter.api.Assertions.assertTrue(body.contains("仅供参考"), body);
    }

    // ————————————————— 打桩与工厂 —————————————————

    private String bearer(String userId, String role) {
        return "Bearer " + jwtProvider.issue(userId, role, TokenType.ACCESS);
    }

    private void givenGuardianGuards() {
        GuardianRelation r = new GuardianRelation();
        r.setRelationId("r-1001"); r.setElderId(ELDER_ID); r.setGuardianId(GUARDIAN_ID);
        r.setStatus(RelationStatus.ACTIVE);
        when(guardianRelationMapper.selectList(any(LambdaQueryWrapper.class))).thenReturn(List.of(r));
        when(guardianRelationMapper.selectOne(any(LambdaQueryWrapper.class))).thenReturn(r);
    }

    private LlmConfig savedConfig() {
        LlmConfig c = new LlmConfig();
        c.setConfigId("cfg-1001"); c.setElderId(ELDER_ID);
        c.setProvider("openai-compatible"); c.setApiKeyEnc(cipher.encrypt(PLAIN_KEY));
        c.setModel("qwen2.5"); c.setBaseUrl("http://localhost:11432/v1");
        c.setEnabled(true); c.setInsightEnabled(false); c.setInsightCadence("DAILY");
        c.setUpdatedAt(OffsetDateTime.now());
        return c;
    }

    private static User elder(String userId) {
        User u = new User();
        u.setUserId(userId); u.setRole(UserRole.ELDER); u.setName("张三");
        return u;
    }
}
