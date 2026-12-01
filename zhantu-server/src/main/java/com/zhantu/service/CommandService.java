package com.zhantu.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.api.dto.OrderRequest;
import com.zhantu.api.vo.CommandResponse;
import com.zhantu.api.vo.JsonNodeMapper;
import com.zhantu.bridge.EngineBridge;
import com.zhantu.common.BusinessException;
import com.zhantu.common.ErrorCode;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 通用命令网关与单兵下令编排。
 *
 * 白名单校验由引擎侧 COMMANDABLE 权威判定，这里只做路径字符安全校验与响应包装。
 */
@Service
public class CommandService {

    private static final Pattern SAFE_COMMAND_NAME = Pattern.compile("^[A-Za-z0-9_]{1,64}$");

    private final EngineBridge bridge;

    public CommandService(EngineBridge bridge) {
        this.bridge = bridge;
    }

    public CommandResponse execute(String gameId, String name, List<Object> args) {
        if (name == null || !SAFE_COMMAND_NAME.matcher(name).matches()) {
            throw new BusinessException(ErrorCode.PARAM_INVALID, "非法的指令名：" + name);
        }
        JsonNode data = bridge.post("/sessions/" + gameId + "/commands/" + name,
                Map.of("args", args == null ? List.of() : args));
        return new CommandResponse(
                name,
                data.path("ok").asBoolean(true),
                data.path("tracked").asBoolean(false),
                data.path("untracked").asBoolean(false),
                JsonNodeMapper.toObject(data.get("result")));
    }

    public Map<String, Object> order(String gameId, OrderRequest request) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("unitId", request.unitId());
        payload.put("type", request.type());
        if (request.target() != null) {
            payload.put("target", request.target());
        }
        return JsonNodeMapper.toMap(bridge.post("/sessions/" + gameId + "/orders", payload));
    }

    public Map<String, Object> previewUnitOrders(String gameId, String unitId) {
        return JsonNodeMapper.toMap(bridge.get("/sessions/" + gameId + "/orders/preview/" + unitId));
    }

    public Map<String, Object> previewOrder(String gameId, OrderRequest request) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("unitId", request.unitId());
        payload.put("type", request.type());
        if (request.target() != null) {
            payload.put("target", request.target());
        }
        return JsonNodeMapper.toMap(bridge.post("/sessions/" + gameId + "/orders/preview", payload));
    }
}
