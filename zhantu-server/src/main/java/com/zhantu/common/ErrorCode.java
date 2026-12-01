package com.zhantu.common;

import org.springframework.http.HttpStatus;

/**
 * 业务错误码。号段按 HTTP 语义分组，便于 CLI 判断是否需要重试。
 */
public enum ErrorCode {

    /** 成功 */
    OK(0, HttpStatus.OK),

    /** 参数校验失败 */
    PARAM_INVALID(40001, HttpStatus.BAD_REQUEST),
    /** 请求体无法解析 */
    BAD_REQUEST(40002, HttpStatus.BAD_REQUEST),

    /** 会话不存在或已过期 */
    SESSION_NOT_FOUND(40401, HttpStatus.NOT_FOUND),
    /** 资源不存在 */
    NOT_FOUND(40402, HttpStatus.NOT_FOUND),

    /** 引擎拒绝了这条指令（玩法层面不合法，消息直接透传给用户） */
    ENGINE_REJECTED(40901, HttpStatus.CONFLICT),

    /** 引擎进程不可用 */
    ENGINE_UNAVAILABLE(50301, HttpStatus.SERVICE_UNAVAILABLE),
    /** 引擎调用超时 */
    ENGINE_TIMEOUT(50401, HttpStatus.GATEWAY_TIMEOUT),

    /** 未预期的服务端错误 */
    INTERNAL(50001, HttpStatus.INTERNAL_SERVER_ERROR);

    private final int code;
    private final HttpStatus httpStatus;

    ErrorCode(int code, HttpStatus httpStatus) {
        this.code = code;
        this.httpStatus = httpStatus;
    }

    public int getCode() {
        return code;
    }

    public HttpStatus getHttpStatus() {
        return httpStatus;
    }
}
