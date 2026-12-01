package com.zhantu.repository;

import com.zhantu.domain.entity.SaveSlotEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

/**
 * 存档槽元数据仓储。
 */
public interface SaveSlotRepository extends JpaRepository<SaveSlotEntity, Long> {

    List<SaveSlotEntity> findBySessionIdOrderBySavedAtDesc(String sessionId);

    Optional<SaveSlotEntity> findBySessionIdAndSlotName(String sessionId, String slotName);
}
