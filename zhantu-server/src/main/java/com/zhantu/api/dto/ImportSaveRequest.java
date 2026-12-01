package com.zhantu.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * 导入存档请求。raw 是网页版导出的原生 JSON 字符串。
 */
public record ImportSaveRequest(
        @Pattern(regexp = "civil|ww2|korea|grand", message = "必须是 civil、ww2、korea 或 grand")
        String era,

        @NotBlank(message = "存档内容不能为空")
        String raw
) {
}
