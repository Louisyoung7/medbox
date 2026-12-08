package com.medbox.server.controller;

import com.medbox.server.dto.R;
import com.medbox.server.dto.ai.ChatRequest;
import com.medbox.server.dto.ai.ChatResponse;
import com.medbox.server.dto.ai.LlmConfigRequest;
import com.medbox.server.dto.ai.LlmConfigResponse;
import com.medbox.server.dto.ai.LlmConfigTestResponse;
import com.medbox.server.dto.ai.TranscribeResponse;
import com.medbox.server.service.AiChatService;
import com.medbox.server.service.AiTranscribeService;
import com.medbox.server.service.LlmConfigService;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/v1/ai")
public class AiController {
    private final LlmConfigService configService;
    private final AiChatService chatService;
    private final AiTranscribeService transcribeService;

    public AiController(LlmConfigService configService, AiChatService chatService,
                        AiTranscribeService transcribeService) {
        this.configService = configService;
        this.chatService = chatService;
        this.transcribeService = transcribeService;
    }

    @PutMapping("/config")
    public R<LlmConfigResponse> save(@RequestParam("elderId") String elderId,
                                     @RequestBody LlmConfigRequest request) {
        return R.ok(configService.save(elderId, request));
    }

    @GetMapping("/config")
    public R<LlmConfigResponse> get(@RequestParam("elderId") String elderId) {
        return R.ok(configService.get(elderId));
    }

    @PostMapping("/config/test")
    public R<LlmConfigTestResponse> test(@RequestParam("elderId") String elderId) {
        return R.ok(configService.test(elderId));
    }

    @DeleteMapping("/config")
    public R<Void> delete(@RequestParam("elderId") String elderId) {
        configService.delete(elderId);
        return R.ok();
    }

    /** 同步问答。 */
    @PostMapping("/chat")
    public R<ChatResponse> chat(@RequestBody ChatRequest request) {
        return R.ok(chatService.chat(request));
    }

    /** SSE 流式问答：produces 必须显式声明，否则 SseEmitter 会被当成普通对象序列化。 */
    @PostMapping(value = "/chat/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(@RequestBody ChatRequest request) {
        return chatService.stream(request);
    }

    /** 语音转文字：上传录音，返回纯文本由用户在输入框确认后再发送。 */
    @PostMapping(value = "/transcribe", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public R<TranscribeResponse> transcribe(@RequestParam("elderId") String elderId,
                                            @RequestParam("file") MultipartFile file) {
        return R.ok(transcribeService.transcribe(elderId, file));
    }
}
