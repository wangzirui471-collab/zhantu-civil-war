package com.zhantu.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.api.vo.GameSummaryVo;
import com.zhantu.api.vo.LoadSaveResponse;
import com.zhantu.api.vo.SaveSlotVo;
import com.zhantu.bridge.EngineBridge;
import com.zhantu.common.BusinessException;
import com.zhantu.common.ErrorCode;
import com.zhantu.domain.entity.GameSessionEntity;
import com.zhantu.domain.entity.SaveSlotEntity;
import com.zhantu.repository.GameSessionRepository;
import com.zhantu.repository.SaveSlotRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * 命名存档槽持久化编排。
 *
 * 快照 JSON 经引擎 SnapshotStore 原子写盘，H2/MySQL 只存元数据行，
 * 避免 446 KB blob 写放大；同时服务重启后可凭库中索引列出清单并从磁盘恢复会话。
 */
@Service
public class SaveService {

    private static final Logger log = LoggerFactory.getLogger(SaveService.class);

    private final EngineBridge bridge;
    private final SaveSlotRepository saveSlotRepository;
    private final GameSessionRepository sessionRepository;
    private final GameService gameService;

    public SaveService(EngineBridge bridge,
                       SaveSlotRepository saveSlotRepository,
                       GameSessionRepository sessionRepository,
                       GameService gameService) {
        this.bridge = bridge;
        this.saveSlotRepository = saveSlotRepository;
        this.sessionRepository = sessionRepository;
        this.gameService = gameService;
    }

    public List<SaveSlotVo> listSlots(String sessionId) {
        return saveSlotRepository.findBySessionIdOrderBySavedAtDesc(sessionId).stream()
                .map(this::toVo)
                .toList();
    }

    @Transactional
    public SaveSlotVo saveSlot(String sessionId, String rawSlotName) {
        String slotName = rawSlotName == null ? "" : rawSlotName.trim();
        if (slotName.isEmpty()) {
            throw new BusinessException(ErrorCode.PARAM_INVALID, "存档槽名称不能为空。");
        }

        JsonNode written = bridge.post("/sessions/" + sessionId + "/save-slot", Map.of("slotName", slotName));
        String filePath = written.path("file").asText();
        long bytes = written.path("bytes").asLong(0);
        String era = written.path("era").asText("civil");
        String gameDate = written.path("date").asText();
        String player = written.path("player").asText("ccp");
        int ownedCities = written.path("ownedCities").asInt(0);
        int unitCount = written.path("unitCount").asInt(0);

        LocalDateTime now = LocalDateTime.now();
        Optional<SaveSlotEntity> existing = saveSlotRepository.findBySessionIdAndSlotName(sessionId, slotName);
        String previousFile = existing.map(SaveSlotEntity::getFilePath).orElse(null);

        SaveSlotEntity entity = existing.orElseGet(SaveSlotEntity::new);
        entity.setSessionId(sessionId);
        entity.setSlotName(slotName);
        entity.setEra(era);
        entity.setFilePath(filePath);
        entity.setBytes(bytes);
        entity.setGameDate(gameDate);
        entity.setPlayer(player);
        entity.setOwnedCities(ownedCities);
        entity.setSavedAt(now);
        SaveSlotEntity saved = saveSlotRepository.save(entity);

        syncSessionProgress(sessionId, era, player, gameDate, ownedCities, unitCount, now);

        if (previousFile != null && !previousFile.equals(filePath)) {
            deleteSnapshotQuietly(previousFile);
        }
        return toVo(saved);
    }

    @Transactional
    public LoadSaveResponse loadSlot(String sessionId, String slotName) {
        SaveSlotEntity entity = saveSlotRepository.findBySessionIdAndSlotName(sessionId, slotName)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "找不到存档槽：" + slotName));

        JsonNode loaded = bridge.post("/sessions/load", Map.of(
                "era", entity.getEra(),
                "file", entity.getFilePath(),
                "sessionId", sessionId));
        String restoredId = loaded.path("id").asText(sessionId);
        String era = loaded.path("era").asText(entity.getEra());
        JsonNode summaryNode = loaded.path("summary");
        gameService.upsertSessionMetadata(restoredId, era, summaryNode);

        GameSummaryVo summaryVo = gameService.toSummaryVo(summaryNode);
        return new LoadSaveResponse(restoredId, entity.getSlotName(), era, summaryVo);
    }

    @Transactional
    public Map<String, Object> deleteSlot(String sessionId, String slotName) {
        SaveSlotEntity entity = saveSlotRepository.findBySessionIdAndSlotName(sessionId, slotName)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "找不到存档槽：" + slotName));
        String filePath = entity.getFilePath();
        saveSlotRepository.delete(entity);
        deleteSnapshotQuietly(filePath);
        return Map.of("deleted", true, "slotName", slotName);
    }

    private void syncSessionProgress(String sessionId, String era, String player, String gameDate,
                                     int ownedCities, int unitCount, LocalDateTime now) {
        GameSessionEntity session = sessionRepository.findById(sessionId).orElseGet(() -> {
            GameSessionEntity created = new GameSessionEntity();
            created.setId(sessionId);
            created.setCreatedAt(now);
            return created;
        });
        session.setEra(era);
        session.setPlayer(player);
        session.setDate(gameDate);
        session.setOwnedCities(ownedCities);
        session.setUnitCount(unitCount);
        session.setUpdatedAt(now);
        sessionRepository.save(session);
    }

    private void deleteSnapshotQuietly(String relativeFile) {
        try {
            bridge.delete("/snapshots", Map.of("file", relativeFile));
        } catch (RuntimeException ex) {
            log.warn("清理旧快照文件失败（不影响元数据）：{} - {}", relativeFile, ex.getMessage());
        }
    }

    private SaveSlotVo toVo(SaveSlotEntity entity) {
        long savedAtMillis = entity.getSavedAt()
                .atZone(ZoneId.systemDefault())
                .toInstant()
                .toEpochMilli();
        return new SaveSlotVo(
                entity.getId(),
                entity.getSessionId(),
                entity.getSlotName(),
                entity.getEra(),
                entity.getFilePath(),
                entity.getBytes(),
                entity.getGameDate(),
                entity.getPlayer(),
                entity.getOwnedCities(),
                savedAtMillis);
    }
}
