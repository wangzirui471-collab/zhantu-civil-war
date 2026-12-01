package com.zhantu.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * 写入命名存档槽请求。
 */
public record SaveSlotRequest(
        @NotBlank(message = "存档槽名称不能为空")
        @Size(max = 64, message = "存档槽名称不能超过 64 字")
        String slotName
) {
}
