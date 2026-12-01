package com.zhantu.api.vo;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 引擎 JSON 与 Java 视图之间的转换工具。
 *
 * 引擎返回的是动态结构（投影层的字段随玩法演进而增加），
 * 用 Map 承载可以避免每加一个字段就改一次 VO；
 * 强类型 VO 留给接口契约稳定、需要校验的部分（如 DTO）。
 */
public final class JsonNodeMapper {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final TypeReference<LinkedHashMap<String, Object>> MAP_TYPE = new TypeReference<>() {
    };

    private JsonNodeMapper() {
    }

    public static Map<String, Object> toMap(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            return Map.of();
        }
        return MAPPER.convertValue(node, MAP_TYPE);
    }

    public static Object toObject(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            return null;
        }
        return MAPPER.convertValue(node, Object.class);
    }
}
