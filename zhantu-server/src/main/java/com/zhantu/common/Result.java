package com.zhantu.common;

/**
 * 统一返回结构。所有对外接口都返回该类型，前端（CLI）只需判断 code。
 *
 * @param code      0 表示成功，非 0 对应 {@link ErrorCode}
 * @param message   人类可读消息；失败时可能是引擎透传的玩法提示（如「政治点不足」）
 * @param data      业务数据
 * @param timestamp 服务端毫秒时间戳
 */
public record Result<T>(int code, String message, T data, long timestamp) {

    public static <T> Result<T> ok(T data) {
        return new Result<>(0, "ok", data, System.currentTimeMillis());
    }

    public static <T> Result<T> ok() {
        return ok(null);
    }

    public static <T> Result<T> fail(ErrorCode errorCode, String message) {
        return new Result<>(errorCode.getCode(), message, null, System.currentTimeMillis());
    }
}
