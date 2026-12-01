package com.zhantu.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * 单支部队下令或预览请求。
 */
public record OrderRequest(
        @NotBlank(message = "部队 ID 不能为空")
        @Size(max = 64, message = "部队 ID 过长")
        String unitId,

        @NotBlank(message = "命令类型不能为空")
        @Size(max = 32, message = "命令类型过长")
        String type,

        @Size(max = 64, message = "目标城镇 ID 过长")
        String target
) {
}
