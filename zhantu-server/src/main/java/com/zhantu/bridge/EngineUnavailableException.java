package com.zhantu.bridge;

/**
 * 引擎进程不可用（未启动、已退出、握手失败）。
 */
public class EngineUnavailableException extends RuntimeException {

    public EngineUnavailableException(String message) {
        super(message);
    }

    public EngineUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
