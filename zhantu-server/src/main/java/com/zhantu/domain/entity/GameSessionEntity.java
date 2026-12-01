package com.zhantu.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/**
 * 战局会话元数据表。仅存清单与摘要字段，绝不存 446 KB 的战局 blob。
 */
@Entity
@Table(name = "game_sessions")
public class GameSessionEntity {

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 16)
    private String era;

    @Column(name = "scenario_id", length = 64)
    private String scenarioId;

    @Column(nullable = false, length = 16)
    private String player;

    @Column(name = "game_date", nullable = false, length = 16)
    private String date;

    @Column(name = "owned_cities", nullable = false)
    private Integer ownedCities;

    @Column(name = "unit_count", nullable = false)
    private Integer unitCount;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public GameSessionEntity() {
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getEra() {
        return era;
    }

    public void setEra(String era) {
        this.era = era;
    }

    public String getScenarioId() {
        return scenarioId;
    }

    public void setScenarioId(String scenarioId) {
        this.scenarioId = scenarioId;
    }

    public String getPlayer() {
        return player;
    }

    public void setPlayer(String player) {
        this.player = player;
    }

    public String getDate() {
        return date;
    }

    public void setDate(String date) {
        this.date = date;
    }

    public Integer getOwnedCities() {
        return ownedCities;
    }

    public void setOwnedCities(Integer ownedCities) {
        this.ownedCities = ownedCities;
    }

    public Integer getUnitCount() {
        return unitCount;
    }

    public void setUnitCount(Integer unitCount) {
        this.unitCount = unitCount;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }
}
