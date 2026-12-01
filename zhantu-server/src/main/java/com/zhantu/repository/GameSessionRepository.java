package com.zhantu.repository;

import com.zhantu.domain.entity.GameSessionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

/**
 * 战局会话元数据仓储。
 */
public interface GameSessionRepository extends JpaRepository<GameSessionEntity, String> {
}
