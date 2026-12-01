package com.zhantu.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * 修改作战计划请求。所有字段均可选，仅更新传入的字段。
 */
public record UpdatePlanRequest(
        @Size(max = 40, message = "计划名称不能超过 40 字")
        String name,

        @Size(max = 24, message = "单份计划编入部队过多")
        List<@NotBlank(message = "部队 ID 不能为空") String> units,

        @Size(max = 64, message = "目标城镇 ID 过长")
        String target,

        @Pattern(regexp = "advance|siege|intercept|support|defend|entrench|rest|move",
                message = "作战方式不合法")
        String mode,

        @Pattern(regexp = "spearhead|hold|push|fallback",
                message = "作战决心只能是 spearhead、hold、push 或 fallback")
        String stance,

        @Size(max = 12, message = "战线最多包含 12 个城镇")
        List<@NotBlank(message = "战线城镇 ID 不能为空") String> line,

        Boolean autoLine,

        @Size(max = 64, message = "集结城镇 ID 过长")
        String front
) {
}
