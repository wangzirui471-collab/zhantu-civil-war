package com.zhantu.api.vo;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.Map;

/**
 * 战局摘要。这是「一览当前局势」的稳定契约，
 * 与引擎投影的 summary 字段一一对应，但用强类型固定下来。
 */
@Schema(description = "战局摘要")
public record GameSummaryVo(
        @Schema(description = "会话 ID") String id,
        @Schema(description = "当前日期 yyyy-MM-dd", example = "1946-06-26") String date,
        @Schema(description = "玩家阵营", example = "ccp") String player,
        @Schema(description = "玩家阵营中文名", example = "共产党") String playerLabel,
        @Schema(description = "剧本 ID", example = "war1946") String scenarioId,
        @Schema(description = "指挥范围 national / theater") String scope,
        @Schema(description = "当前战区") String area,
        @Schema(description = "历史模式 historical / dynamic") String historyMode,
        @Schema(description = "胜利目标 mainland / all") String goal,
        @Schema(description = "难度 normal / hard / devil") String difficulty,
        @Schema(description = "胜方，未分胜负为 null") String winner,
        @Schema(description = "是否已停战") boolean ceasefire,
        @Schema(description = "双方控制城镇数") Map<String, Object> cities,
        @Schema(description = "双方直属部队数") Map<String, Object> units,
        @Schema(description = "双方总兵力") Map<String, Object> strength,
        @Schema(description = "双方经济指标") Map<String, Object> economy,
        @Schema(description = "双方战争支持度") Map<String, Object> warSupport,
        @Schema(description = "进行中的作战计划数") int plans,
        @Schema(description = "战报总条数") int logLength
) {
}
