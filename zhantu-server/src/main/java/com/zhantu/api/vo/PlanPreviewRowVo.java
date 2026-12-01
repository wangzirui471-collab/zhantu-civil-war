package com.zhantu.api.vo;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

/**
 * 作战计划预览中的单支部队评估行。
 */
@Schema(description = "作战计划单支部队预览")
public record PlanPreviewRowVo(
        @Schema(description = "部队 ID") String unitId,
        @Schema(description = "是否可执行") boolean ok,
        @Schema(description = "拟下达的命令类型") String type,
        @Schema(description = "目标城镇 ID") String target,
        @Schema(description = "预计路线耗时（天）") Integer days,
        @Schema(description = "预计行军路线城镇列表") List<String> route,
        @Schema(description = "是否为先期集结") Boolean assembly,
        @Schema(description = "是否为阶段推进") Boolean staging,
        @Schema(description = "不可执行原因（中文，面向玩家）") String error
) {
}
