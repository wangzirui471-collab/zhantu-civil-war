package com.zhantu.cli.client;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * 命令行运行期错误：区分玩法拒绝（40901）与普通参数/网络错误，保证友好中文提示与准确退出码。
 */
public class CliException extends RuntimeException {

    public static final int EXIT_ENGINE_REJECTED = 2;

    private final int exitCode;
    private final boolean engineRejected;
    private final JsonNode rawResult;

    public CliException(int exitCode, String message) {
        this(exitCode, message, false, null);
    }

    public CliException(int exitCode, String message, boolean engineRejected, JsonNode rawResult) {
        super(message);
        this.exitCode = exitCode;
        this.engineRejected = engineRejected;
        this.rawResult = rawResult;
    }

    public int getExitCode() {
        return exitCode;
    }

    public boolean isEngineRejected() {
        return engineRejected;
    }

    public JsonNode getRawResult() {
        return rawResult;
    }
}
