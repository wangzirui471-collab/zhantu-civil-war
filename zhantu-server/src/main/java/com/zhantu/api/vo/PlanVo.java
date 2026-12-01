package com.zhantu.api.vo;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

/**
 * 作战计划视图。字段固定，便于 CLI 与客户端直接绑定。
 */
@Schema(description = "作战计划")
public record PlanVo(
        @Schema(description = "计划 ID") String id,
        @Schema(description = "计划名称") String name,
        @Schema(description = "所属阵营") String side,
        @Schema(description = "编入部队 ID 列表") List<String> units,
        @Schema(description = "目标城镇 ID") String target,
        @Schema(description = "作战方式") String mode,
        @Schema(description = "状态 draft / active / paused / completed") String status,
        @Schema(description = "是否委任司令员") boolean delegated,
        @Schema(description = "作战决心 spearhead / hold / push / fallback") String stance,
        @Schema(description = "战线城镇列表") List<String> line,
        @Schema(description = "是否自动生成战线") boolean autoLine,
        @Schema(description = "集结城镇 ID") String front,
        @Schema(description = "创建日期 yyyy-MM-dd") String created,
        @Schema(description = "更新日期 yyyy-MM-dd") String updated,
        @Schema(description = "执行日期 yyyy-MM-dd") String executed
) {
}
