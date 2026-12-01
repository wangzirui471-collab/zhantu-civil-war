package com.zhantu.api.vo;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * 通用命令网关响应。必带 tracked / untracked 标记，供客户端判断是否可撤销/回放。
 */
@Schema(description = "命令执行结果")
public record CommandResponse(
        @Schema(description = "指令名称") String command,
        @Schema(description = "是否执行成功") boolean ok,
        @Schema(description = "是否已纳入时间线（支持撤销与回放）") boolean tracked,
        @Schema(description = "是否属于未跟踪的改状态操作") boolean untracked,
        @Schema(description = "引擎返回的原始结果") Object result
) {
}
