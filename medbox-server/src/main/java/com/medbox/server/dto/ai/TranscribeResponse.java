package com.medbox.server.dto.ai;

/** 语音转写结果（spec 11：录音上传后只回文字，由用户在输入框确认后再发送）。 */
public record TranscribeResponse(String text) {}
