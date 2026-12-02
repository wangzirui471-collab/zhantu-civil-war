package com.zhantu.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.api.dto.CreateGameRequest;
import com.zhantu.api.vo.CreateGameResponse;
import com.zhantu.api.vo.GameSummaryVo;
import com.zhantu.api.vo.JsonNodeMapper;
import com.zhantu.bridge.EngineBridge;
import com.zhantu.common.BusinessException;
import com.zhantu.common.ErrorCode;
import com.zhantu.domain.entity.GameSessionEntity;
import com.zhantu.repository.GameSessionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 战局会话编排与元数据持久化。
 *
 * 本层不计算任何玩法规则——规则全部在引擎里。
 * 这里只负责：参数整形、调用桥接、结果投影、同步会话元数据入库。
 */
@Service
public class GameService {

    private static final Pattern SAFE_SESSION_ID = Pattern.compile("^[A-Za-z0-9_-]{1,64}$");

    private final EngineBridge bridge;
    private final GameSessionRepository sessionRepository;

    public GameService(EngineBridge bridge, GameSessionRepository sessionRepository) {
        this.bridge = bridge;
        this.sessionRepository = sessionRepository;
    }

    private String validId(String id) {
        if (id == null || !SAFE_SESSION_ID.matcher(id).matches() || "import".equals(id) || "load".equals(id)) {
            throw new BusinessException(ErrorCode.PARAM_INVALID, "非法的战局会话 ID：" + id);
        }
        return id;
    }

    @Transactional
    public CreateGameResponse create(CreateGameRequest request) {
        Map<String, Object> payload = new LinkedHashMap<>();
        String era = request.era() == null ? "civil" : request.era();
        payload.put("era", era);
        putIfPresent(payload, "scenarioId", request.scenarioId());
        putIfPresent(payload, "side", request.side());
        putIfPresent(payload, "difficulty", request.difficulty());
        putIfPresent(payload, "historyMode", request.historyMode());
        putIfPresent(payload, "goal", request.goal());
        putIfPresent(payload, "scope", request.scope());
        putIfPresent(payload, "area", request.area());
        putIfPresent(payload, "prepDays", request.prepDays());

        JsonNode data = bridge.post("/sessions", payload);
        String id = data.path("id").asText();
        String resolvedEra = data.path("era").asText(era);
        JsonNode summary = data.path("summary");
        upsertSessionMetadata(id, resolvedEra, summary);
        return CreateGameResponse.of(id, resolvedEra, summary);
    }

    /** 强类型摘要：字段固定，便于 CLI 直接绑定。 */
    public GameSummaryVo summaryVo(String id) {
        return toSummaryVo(toMap(bridge.get("/sessions/" + validId(id))));
    }

    public GameSummaryVo toSummaryVo(JsonNode node) {
        return toSummaryVo(toMap(node));
    }

    public GameSummaryVo toSummaryVo(Map<String, Object> raw) {
        return new GameSummaryVo(
                str(raw.get("id")),
                str(raw.get("date")),
                str(raw.get("player")),
                str(raw.get("playerLabel")),
                str(raw.get("scenarioId")),
                str(raw.get("scope")),
                str(raw.get("area")),
                str(raw.get("historyMode")),
                str(raw.get("goal")),
                str(raw.get("difficulty")),
                str(raw.get("winner")),
                Boolean.TRUE.equals(raw.get("ceasefire")),
                asMap(raw.get("cities")),
                asMap(raw.get("units")),
                asMap(raw.get("strength")),
                asMap(raw.get("economy")),
                asMap(raw.get("warSupport")),
                asInt(raw.get("plans")),
                asInt(raw.get("logLength")));
    }

    public List<?> list() {
        return (List<?>) JsonNodeMapper.toObject(bridge.get("/sessions"));
    }

    @Transactional
    public Map<String, Object> destroy(String id) {
        String safeId = validId(id);
        Map<String, Object> out = toMap(bridge.delete("/sessions/" + safeId));
        if (sessionRepository.existsById(safeId)) {
            sessionRepository.deleteById(safeId);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> step(String id, int days) {
        String safeId = validId(id);
        Map<String, Object> result = toMap(bridge.post("/sessions/" + safeId + "/step", Map.of("days", days)));
        JsonNode latest = bridge.get("/sessions/" + safeId);
        String resolvedEra = sessionRepository.findById(safeId).map(GameSessionEntity::getEra).orElse("civil");
        upsertSessionMetadata(safeId, resolvedEra, latest);
        return result;
    }

    public Map<String, Object> units(String id, Map<String, ?> query) {
        return toMap(bridge.get("/sessions/" + validId(id) + "/units", query));
    }

    public Map<String, Object> cities(String id, Map<String, ?> query) {
        return toMap(bridge.get("/sessions/" + validId(id) + "/cities", query));
    }

    public Map<String, Object> logs(String id, Map<String, ?> query) {
        return toMap(bridge.get("/sessions/" + validId(id) + "/logs", query));
    }

    public String export(String id) {
        return bridge.getRaw("/sessions/" + validId(id) + "/export");
    }

    @Transactional
    public Map<String, Object> importSave(String era, String raw) {
        String resolvedEra = era == null ? "civil" : era;
        JsonNode data = bridge.post("/sessions/import", Map.of("era", resolvedEra, "raw", raw));
        String id = data.path("id").asText();
        JsonNode summary = data.path("summary");
        if (!id.isEmpty() && summary != null && !summary.isMissingNode()) {
            upsertSessionMetadata(id, data.path("era").asText(resolvedEra), summary);
        }
        return toMap(data);
    }

    public Map<String, Object> snapshot(String id) {
        return toMap(bridge.post("/sessions/" + validId(id) + "/snapshot", null));
    }

    /** 同步会话元数据行（供建局、导入、读档复用）。 */
    @Transactional
    public void upsertSessionMetadata(String id, String era, JsonNode summary) {
        LocalDateTime now = LocalDateTime.now();
        GameSessionEntity entity = sessionRepository.findById(id).orElseGet(() -> {
            GameSessionEntity created = new GameSessionEntity();
            created.setId(id);
            created.setCreatedAt(now);
            return created;
        });
        String player = summary.path("player").asText("ccp");
        entity.setEra(era == null ? "civil" : era);
        entity.setScenarioId(summary.path("scenarioId").isNull() ? null : summary.path("scenarioId").asText(null));
        entity.setPlayer(player);
        entity.setDate(summary.path("date").asText("1946-06-26"));
        entity.setOwnedCities(summary.path("cities").path(player).asInt(0));
        entity.setUnitCount(summary.path("units").path(player).asInt(0));
        entity.setUpdatedAt(now);
        sessionRepository.save(entity);
    }

    private static String str(Object value) {
        return value == null ? null : String.valueOf(value);
    }

    private static int asInt(Object value) {
        return value instanceof Number number ? number.intValue() : 0;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object value) {
        return value instanceof Map ? (Map<String, Object>) value : Map.of();
    }

    private void putIfPresent(Map<String, Object> target, String key, Object value) {
        if (value != null) {
            target.put(key, value);
        }
    }

    private Map<String, Object> toMap(JsonNode node) {
        return JsonNodeMapper.toMap(node);
    }
}
