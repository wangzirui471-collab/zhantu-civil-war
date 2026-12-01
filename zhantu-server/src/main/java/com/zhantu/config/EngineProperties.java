package com.zhantu.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 引擎桥接配置。全部来自 application.yml，禁止硬编码。
 */
@ConfigurationProperties(prefix = "zhantu.engine")
public class EngineProperties {

    /** Node 可执行文件 */
    private String command = "node";

    /** 引擎服务入口脚本路径 */
    private String entry = "../engine-service/bin/engine-service.js";

    /** 握手超时（毫秒） */
    private long startupTimeoutMs = 15000;

    /** 单次调用超时（毫秒） */
    private long callTimeoutMs = 60000;

    /** 会话空闲逐出（分钟），透传给引擎 */
    private int idleEvictMinutes = 30;

    /** 引擎数据目录 */
    private String dataDir = "../engine-service/data";

    public String getCommand() {
        return command;
    }

    public void setCommand(String command) {
        this.command = command;
    }

    public String getEntry() {
        return entry;
    }

    public void setEntry(String entry) {
        this.entry = entry;
    }

    public long getStartupTimeoutMs() {
        return startupTimeoutMs;
    }

    public void setStartupTimeoutMs(long startupTimeoutMs) {
        this.startupTimeoutMs = startupTimeoutMs;
    }

    public long getCallTimeoutMs() {
        return callTimeoutMs;
    }

    public void setCallTimeoutMs(long callTimeoutMs) {
        this.callTimeoutMs = callTimeoutMs;
    }

    public int getIdleEvictMinutes() {
        return idleEvictMinutes;
    }

    public void setIdleEvictMinutes(int idleEvictMinutes) {
        this.idleEvictMinutes = idleEvictMinutes;
    }

    public String getDataDir() {
        return dataDir;
    }

    public void setDataDir(String dataDir) {
        this.dataDir = dataDir;
    }
}
