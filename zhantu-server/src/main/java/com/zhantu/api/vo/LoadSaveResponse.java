package com.zhantu.api.vo;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * 载入命名存档的响应。
 */
@Schema(description = "载入存档响应")
public record LoadSaveResponse(
        @Schema(description = "恢复后的会话 ID") String sessionId,
        @Schema(description = "载入的存档槽名称") String slotName,
        @Schema(description = "时代") String era,
        @Schema(description = "载入后的战局摘要") GameSummaryVo summary
) {
}
