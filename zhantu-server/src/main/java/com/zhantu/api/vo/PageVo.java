package com.zhantu.api.vo;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

/**
 * 通用分页信封。
 *
 * 引擎侧投影已经完成了切片，本 VO 只负责把「分页元信息 + 当前页数据」摆成稳定契约。
 *
 * @param <T> 元素类型
 */
@Schema(description = "分页结果")
public record PageVo<T>(
        @Schema(description = "当前页号，从 0 开始") int page,
        @Schema(description = "每页条数") int size,
        @Schema(description = "总条数") int total,
        @Schema(description = "总页数") int totalPages,
        @Schema(description = "当前页数据") List<T> items
) {
    public static <T> PageVo<T> from(PageResult<T> result) {
        return new PageVo<>(result.page(), result.size(), result.total(), result.totalPages(), result.items());
    }

    /** 投影层的中间形态，便于在 Service 内做类型转换。 */
    public record PageResult<T>(int page, int size, int total, int totalPages, List<T> items) {
    }
}
