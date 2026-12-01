package com.zhantu.api.vo;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.Map;

/**
 * 建局响应。只回传会话 ID 与摘要，绝不回传完整 state（446 KB）。
 */
public record CreateGameResponse(
        String id,
        String era,
        Map<String, Object> summary
) {
    public static CreateGameResponse of(String id, String era, JsonNode summaryNode) {
        return new CreateGameResponse(id, era, JsonNodeMapper.toMap(summaryNode));
    }
}
