package com.zhantu.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.api.vo.JsonNodeMapper;
import com.zhantu.bridge.EngineBridge;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 静态目录：剧本、城镇、部队、将领、派系、事件、历史节点。
 *
 * 这些数据不随战局变化，源自我方引擎服务读取的同一份 data 目录，
 * 因此客户端拿到的定义与引擎实际使用的完全一致。
 */
@Service
public class CatalogService {

    private final EngineBridge bridge;

    public CatalogService(EngineBridge bridge) {
        this.bridge = bridge;
    }

    public List<?> eras() {
        return (List<?>) JsonNodeMapper.toObject(bridge.get("/catalog/eras"));
    }

    public Map<String, Object> metadata(String era) {
        return JsonNodeMapper.toMap(bridge.get("/catalog/metadata", eraQuery(era)));
    }

    public List<?> scenarios(String era) {
        return (List<?>) JsonNodeMapper.toObject(bridge.get("/catalog/scenarios", eraQuery(era)));
    }

    public Map<String, Object> cities(String era, Map<String, ?> query) {
        return JsonNodeMapper.toMap(bridge.get("/catalog/cities", merged(era, query)));
    }

    public Map<String, Object> units(String era, Map<String, ?> query) {
        return JsonNodeMapper.toMap(bridge.get("/catalog/units", merged(era, query)));
    }

    public Map<String, Object> leaders(String era, Map<String, ?> query) {
        return JsonNodeMapper.toMap(bridge.get("/catalog/leaders", merged(era, query)));
    }

    public Map<String, Object> groups(String era, Map<String, ?> query) {
        return JsonNodeMapper.toMap(bridge.get("/catalog/groups", merged(era, query)));
    }

    public Map<String, Object> events(String era, Map<String, ?> query) {
        return JsonNodeMapper.toMap(bridge.get("/catalog/events", merged(era, query)));
    }

    public Map<String, Object> checkpoints(String era, Map<String, ?> query) {
        return JsonNodeMapper.toMap(bridge.get("/catalog/checkpoints", merged(era, query)));
    }

    private Map<String, Object> eraQuery(String era) {
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("era", era == null ? "civil" : era);
        return query;
    }

    private Map<String, Object> merged(String era, Map<String, ?> extra) {
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("era", era == null ? "civil" : era);
        if (extra != null) {
            extra.forEach((key, value) -> {
                if (value != null) {
                    query.put(key, value);
                }
            });
        }
        return query;
    }

    /** 供 GameService 复用的原始读取，避免两处各写一遍 JSON 转换。 */
    public JsonNode raw(String path, Map<String, ?> query) {
        return bridge.get(path, query);
    }
}
