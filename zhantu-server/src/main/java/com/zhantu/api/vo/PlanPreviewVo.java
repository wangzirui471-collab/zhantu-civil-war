package com.zhantu.api.vo;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

/**
 * 作战计划预览结果。即使所有部队均不可执行也正常返回，并在 rows 中给出每支部队的原因。
 */
@Schema(description = "作战计划预览结果")
public record PlanPreviewVo(
        @Schema(description = "是否至少有一支部队可执行") boolean ok,
        @Schema(description = "可执行部队数") int ready,
        @Schema(description = "计划总部队数") int total,
        @Schema(description = "最长路线耗时（天）") int days,
        @Schema(description = "逐支部队评估明细") List<PlanPreviewRowVo> rows
) {
}
