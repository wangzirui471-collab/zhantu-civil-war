package com.zhantu.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.LocalDateTime;

/**
 * 存档槽元数据表。实际快照 JSON 经引擎 SnapshotStore 原子写盘，库里只存索引与相对路径。
 */
@Entity
@Table(name = "save_slots", uniqueConstraints = {
        @UniqueConstraint(name = "uk_save_slots_session_slot", columnNames = {"session_id", "slot_name"})
})
public class SaveSlotEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "session_id", nullable = false, length = 64)
    private String sessionId;

    @Column(name = "slot_name", nullable = false, length = 64)
    private String slotName;

    @Column(nullable = false, length = 16)
    private String era;

    @Column(name = "file_path", nullable = false, length = 255)
    private String filePath;

    @Column(nullable = false)
    private Long bytes;

    @Column(name = "game_date", nullable = false, length = 16)
    private String gameDate;

    @Column(nullable = false, length = 16)
    private String player;

    @Column(name = "owned_cities", nullable = false)
    private Integer ownedCities;

    @Column(name = "saved_at", nullable = false)
    private LocalDateTime savedAt;

    public SaveSlotEntity() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getSessionId() {
        return sessionId;
    }

    public void setSessionId(String sessionId) {
        this.sessionId = sessionId;
    }

    public String getSlotName() {
        return slotName;
    }

    public void setSlotName(String slotName) {
        this.slotName = slotName;
    }

    public String getEra() {
        return era;
    }

    public void setEra(String era) {
        this.era = era;
    }

    public String getFilePath() {
        return filePath;
    }

    public void setFilePath(String filePath) {
        this.filePath = filePath;
    }

    public Long getBytes() {
        return bytes;
    }

    public void setBytes(Long bytes) {
        this.bytes = bytes;
    }

    public String getGameDate() {
        return gameDate;
    }

    public void setGameDate(String gameDate) {
        this.gameDate = gameDate;
    }

    public String getPlayer() {
        return player;
    }

    public void setPlayer(String player) {
        this.player = player;
    }

    public Integer getOwnedCities() {
        return ownedCities;
    }

    public void setOwnedCities(Integer ownedCities) {
        this.ownedCities = ownedCities;
    }

    public LocalDateTime getSavedAt() {
        return savedAt;
    }

    public void setSavedAt(LocalDateTime savedAt) {
        this.savedAt = savedAt;
    }
}
