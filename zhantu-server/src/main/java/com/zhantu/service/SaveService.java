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
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * 命名存档槽持久化编排。
 *
 * 快照 JSON 经引擎 SnapshotStore 原子写盘，H2/MySQL 只存元数据行，
 * 避免 446 KB blob 写放大；同时服务重启后可凭库中索引列出清单并从磁盘恢复会话。
 */
@Service
public class SaveService {

    private static final Logger log = LoggerFactory.getLogger(SaveService.class);
    private static final Pattern SAFE_SESSION_ID = Pattern.compile("^[A-Za-z0-9_-]{1,64}$");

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

    private String validSessionId(String sessionId) {
        if (sessionId == null || !SAFE_SESSION_ID.matcher(sessionId).matches()
                || "import".equals(sessionId) || "load".equals(sessionId)) {
            throw new BusinessException(ErrorCode.PARAM_INVALID, "非法的战局会话 ID：" + sessionId);
        }
        return sessionId;
    }

    public List<SaveSlotVo> listSlots(String sessionId) {
        return saveSlotRepository.findBySessionIdOrderBySavedAtDesc(validSessionId(sessionId)).stream()
                .map(this::toVo)
                .toList();
    }

    @Transactional
    public SaveSlotVo saveSlot(String sessionId, String rawSlotName) {
        String safeSessionId = validSessionId(sessionId);
        String slotName = rawSlotName == null ? "" : rawSlotName.trim();
        if (slotName.isEmpty()) {
            throw new BusinessException(ErrorCode.PARAM_INVALID, "存档槽名称不能为空。");
        }

        JsonNode written = bridge.post("/sessions/" + safeSessionId + "/save-slot", Map.of("slotName", slotName));
        String filePath = written.path("file").asText();
        long bytes = written.path("bytes").asLong(0);
        String era = written.path("era").asText("civil");
        String gameDate = written.path("date").asText();
        String player = written.path("player").asText("ccp");
        int ownedCities = written.path("ownedCities").asInt(0);
        int unitCount = written.path("unitCount").asInt(0);

        LocalDateTime now = LocalDateTime.now();
        Optional<SaveSlotEntity> existing = saveSlotRepository.findBySessionIdAndSlotName(safeSessionId, slotName);
        String previousFile = existing.map(SaveSlotEntity::getFilePath).orElse(null);

        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    if (previousFile != null && !previousFile.equals(filePath)) {
                        deleteSnapshotQuietly(previousFile);
                    }
                }

                @Override
                public void afterCompletion(int status) {
                    if (status != STATUS_COMMITTED && filePath != null && !filePath.isEmpty()) {
                        deleteSnapshotQuietly(filePath);
                    }
                }
            });
        }

        SaveSlotEntity entity = existing.orElseGet(SaveSlotEntity::new);
        entity.setSessionId(safeSessionId);
        entity.setSlotName(slotName);
        entity.setEra(era);
        entity.setFilePath(filePath);
        entity.setBytes(bytes);
        entity.setGameDate(gameDate);
        entity.setPlayer(player);
        entity.setOwnedCities(ownedCities);
        entity.setSavedAt(now);
        SaveSlotEntity saved = saveSlotRepository.save(entity);

        syncSessionProgress(safeSessionId, era, player, gameDate, ownedCities, unitCount, now);

        if (!TransactionSynchronizationManager.isSynchronizationActive()
                && previousFile != null && !previousFile.equals(filePath)) {
            deleteSnapshotQuietly(previousFile);
        }
        return toVo(saved);
    }

    @Transactional
    public LoadSaveResponse loadSlot(String sessionId, String slotName) {
        String safeSessionId = validSessionId(sessionId);
        SaveSlotEntity entity = saveSlotRepository.findBySessionIdAndSlotName(safeSessionId, slotName)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "找不到存档槽：" + slotName));

        JsonNode loaded = bridge.post("/sessions/load", Map.of(
                "era", entity.getEra(),
                "file", entity.getFilePath(),
                "sessionId", safeSessionId));
        String restoredId = loaded.path("id").asText(safeSessionId);
        String era = loaded.path("era").asText(entity.getEra());
        JsonNode summaryNode = loaded.path("summary");
        gameService.upsertSessionMetadata(restoredId, era, summaryNode);

        GameSummaryVo summaryVo = gameService.toSummaryVo(summaryNode);
        return new LoadSaveResponse(restoredId, entity.getSlotName(), era, summaryVo);
    }

    @Transactional
    public Map<String, Object> deleteSlot(String sessionId, String slotName) {
        String safeSessionId = validSessionId(sessionId);
        SaveSlotEntity entity = saveSlotRepository.findBySessionIdAndSlotName(safeSessionId, slotName)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "找不到存档槽：" + slotName));
        String filePath = entity.getFilePath();
        saveSlotRepository.delete(entity);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    deleteSnapshotQuietly(filePath);
                }
            });
        } else {
            deleteSnapshotQuietly(filePath);
        }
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
