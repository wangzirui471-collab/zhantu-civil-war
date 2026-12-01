package com.zhantu.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

/**
 * 推进请求。天数为正，上限保护避免一次请求跑太久。
 */
public record StepRequest(
        @Min(value = 1, message = "至少推进 1 天")
        @Max(value = 3650, message = "单次推进不能超过 3650 天")
        Integer days
) {
    public int daysOrDefault() {
        return days == null ? 1 : days;
    }
}
