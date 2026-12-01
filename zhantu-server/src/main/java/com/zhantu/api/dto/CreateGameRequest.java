package com.zhantu.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * 建局请求。
 */
public record CreateGameRequest(
        @Pattern(regexp = "civil|ww2|korea|grand", message = "必须是 civil、ww2、korea 或 grand")
        String era,

        @Size(max = 64, message = "剧本 ID 过长")
        String scenarioId,

        @Pattern(regexp = "ccp|roc", message = "阵营只能是 ccp 或 roc")
        String side,

        @Pattern(regexp = "normal|hard|devil", message = "难度只能是 normal、hard 或 devil")
        String difficulty,

        @Pattern(regexp = "historical|dynamic", message = "历史模式只能是 historical 或 dynamic")
        String historyMode,

        @Pattern(regexp = "mainland|all", message = "目标只能是 mainland 或 all")
        String goal,

        @Pattern(regexp = "national|theater", message = "指挥范围只能是 national 或 theater")
        String scope,

        @Size(max = 32, message = "战区名过长")
        String area,

        @Min(value = 0, message = "筹备天数不能为负")
        @Max(value = 730, message = "筹备天数不能超过 730")
        Integer prepDays
) {
}
