package com.zhantu.bridge;

/**
 * 引擎调用超时。
 */
public class EngineTimeoutException extends RuntimeException {

    public EngineTimeoutException(String message) {
        super(message);
    }

    public EngineTimeoutException(String message, Throwable cause) {
        super(message, cause);
    }
}
