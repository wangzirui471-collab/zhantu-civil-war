package com.zhantu.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.api.dto.CreatePlanRequest;
import com.zhantu.api.dto.UpdatePlanRequest;
import com.zhantu.api.vo.JsonNodeMapper;
import com.zhantu.api.vo.PlanPreviewRowVo;
import com.zhantu.api.vo.PlanPreviewVo;
import com.zhantu.api.vo.PlanVo;
import com.zhantu.bridge.EngineBridge;
import com.zhantu.common.BusinessException;
import com.zhantu.common.ErrorCode;
import org.springframework.stereotype.Service;
import org.springframework.web.util.UriUtils;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 作战计划编排。所有计划规则计算均委托引擎，本层仅做参数整形与强类型投影。
 */
@Service
public class PlanService {

    private static final Pattern SAFE_SESSION_ID = Pattern.compile("^[A-Za-z0-9_-]{1,64}$");

    private final EngineBridge bridge;

    public PlanService(EngineBridge bridge) {
        this.bridge = bridge;
    }

    private String validGameId(String gameId) {
        if (gameId == null || !SAFE_SESSION_ID.matcher(gameId).matches() || "import".equals(gameId) || "load".equals(gameId)) {
            throw new BusinessException(ErrorCode.PARAM_INVALID, "非法的战局会话 ID：" + gameId);
        }
        return gameId;
    }

    private String encodePlanId(String planId) {
        if (planId == null || planId.isBlank() || planId.contains("/") || planId.contains("\\") || planId.contains("..")) {
            throw new BusinessException(ErrorCode.PARAM_INVALID, "非法的作战计划 ID：" + planId);
        }
        return UriUtils.encodePathSegment(planId, StandardCharsets.UTF_8);
    }

    public List<PlanVo> list(String gameId) {
        JsonNode data = bridge.get("/sessions/" + validGameId(gameId) + "/plans");
        List<PlanVo> result = new ArrayList<>();
        if (data != null && data.isArray()) {
            for (JsonNode item : data) {
                result.add(toPlanVo(item));
            }
        }
        return result;
    }

    public PlanVo get(String gameId, String planId) {
        return toPlanVo(bridge.get("/sessions/" + validGameId(gameId) + "/plans/" + encodePlanId(planId)));
    }

    public PlanVo create(String gameId, CreatePlanRequest request) {
        Map<String, Object> payload = new LinkedHashMap<>();
        putIfPresent(payload, "name", request.name());
        payload.put("units", request.units());
        payload.put("target", request.target());
        putIfPresent(payload, "mode", request.mode());
        putIfPresent(payload, "stance", request.stance());
        putIfPresent(payload, "line", request.line());
        putIfPresent(payload, "autoLine", request.autoLine());
        putIfPresent(payload, "front", request.front());
        return toPlanVo(bridge.post("/sessions/" + validGameId(gameId) + "/plans", payload));
    }

    public PlanVo update(String gameId, String planId, UpdatePlanRequest request) {
        Map<String, Object> payload = new LinkedHashMap<>();
        putIfPresent(payload, "name", request.name());
        putIfPresent(payload, "units", request.units());
        putIfPresent(payload, "target", request.target());
        putIfPresent(payload, "mode", request.mode());
        putIfPresent(payload, "stance", request.stance());
        putIfPresent(payload, "line", request.line());
        putIfPresent(payload, "autoLine", request.autoLine());
        putIfPresent(payload, "front", request.front());
        return toPlanVo(bridge.put("/sessions/" + validGameId(gameId) + "/plans/" + encodePlanId(planId), payload));
    }

    public PlanPreviewVo preview(String gameId, String planId) {
        JsonNode data = bridge.get("/sessions/" + validGameId(gameId) + "/plans/" + encodePlanId(planId) + "/preview");
        List<PlanPreviewRowVo> rows = new ArrayList<>();
        JsonNode rowsNode = data.path("rows");
        if (rowsNode.isArray()) {
            for (JsonNode row : rowsNode) {
                rows.add(toPreviewRowVo(row));
            }
        }
        return new PlanPreviewVo(
                data.path("ok").asBoolean(false),
                data.path("ready").asInt(0),
                data.path("total").asInt(rows.size()),
                data.path("days").asInt(0),
                rows);
    }

    public Map<String, Object> execute(String gameId, String planId) {
        return JsonNodeMapper.toMap(bridge.post("/sessions/" + validGameId(gameId) + "/plans/" + encodePlanId(planId) + "/execute", null));
    }

    public Map<String, Object> pause(String gameId, String planId) {
        return JsonNodeMapper.toMap(bridge.post("/sessions/" + validGameId(gameId) + "/plans/" + encodePlanId(planId) + "/pause", null));
    }

    public Map<String, Object> delegate(String gameId, String planId, boolean delegated) {
        return JsonNodeMapper.toMap(bridge.post(
                "/sessions/" + validGameId(gameId) + "/plans/" + encodePlanId(planId) + "/delegate",
                Map.of("delegated", delegated)));
    }

    public Map<String, Object> remove(String gameId, String planId) {
        return JsonNodeMapper.toMap(bridge.delete("/sessions/" + validGameId(gameId) + "/plans/" + encodePlanId(planId)));
    }

    private PlanVo toPlanVo(JsonNode node) {
        return new PlanVo(
                textOrNull(node, "id"),
                textOrNull(node, "name"),
                textOrNull(node, "side"),
                stringList(node.path("units")),
                textOrNull(node, "target"),
                textOrNull(node, "mode"),
                textOrNull(node, "status"),
                node.path("delegated").asBoolean(false),
                textOrNull(node, "stance"),
                stringList(node.path("line")),
                node.path("autoLine").asBoolean(false),
                textOrNull(node, "front"),
                textOrNull(node, "created"),
                textOrNull(node, "updated"),
                textOrNull(node, "executed"));
    }

    private PlanPreviewRowVo toPreviewRowVo(JsonNode row) {
        return new PlanPreviewRowVo(
                textOrNull(row, "unitId"),
                row.path("ok").asBoolean(false),
                textOrNull(row, "type"),
                textOrNull(row, "target"),
                row.hasNonNull("days") ? row.get("days").asInt() : null,
                row.hasNonNull("route") ? stringList(row.get("route")) : null,
                row.hasNonNull("assembly") ? row.get("assembly").asBoolean() : null,
                row.hasNonNull("staging") ? row.get("staging").asBoolean() : null,
                textOrNull(row, "error"));
    }

    private static String textOrNull(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return (value == null || value.isNull()) ? null : value.asText();
    }

    private static List<String> stringList(JsonNode arrayNode) {
        if (arrayNode == null || !arrayNode.isArray()) {
            return List.of();
        }
        List<String> list = new ArrayList<>();
        for (JsonNode item : arrayNode) {
            list.add(item.asText());
        }
        return list;
    }

    private static void putIfPresent(Map<String, Object> target, String key, Object value) {
        if (value != null) {
            target.put(key, value);
        }
    }
}
