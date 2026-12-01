package com.zhantu.api.vo;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * 存档槽视图。时间戳使用毫秒 long，日期为 yyyy-MM-dd 字符串。
 */
@Schema(description = "存档槽信息")
public record SaveSlotVo(
        @Schema(description = "记录 ID") Long id,
        @Schema(description = "战局会话 ID") String sessionId,
        @Schema(description = "存档槽名称") String slotName,
        @Schema(description = "时代 civil / ww2 / korea / grand") String era,
        @Schema(description = "快照文件相对路径") String filePath,
        @Schema(description = "快照大小（字节）") long bytes,
        @Schema(description = "存档时的游戏日期 yyyy-MM-dd") String gameDate,
        @Schema(description = "玩家阵营") String player,
        @Schema(description = "己方控制城镇数") int ownedCities,
        @Schema(description = "保存时间戳（毫秒）") long savedAt
) {
}
