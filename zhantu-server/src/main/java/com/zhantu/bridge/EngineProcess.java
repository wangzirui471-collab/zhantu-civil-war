package com.zhantu.bridge;

import com.zhantu.config.EngineProperties;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Node 引擎进程的生命周期管理。
 *
 * 握手协议：引擎监听随机端口后，向 stdout 打印一行
 * {@code ENGINE_READY {"port":NNNN}}，本类读取该行完成端口发现。
 * 其余输出一律当日志转发，避免污染握手。
 */
@Component
public class EngineProcess {

    private static final Logger log = LoggerFactory.getLogger(EngineProcess.class);
    private static final String READY_PREFIX = "ENGINE_READY ";

    private final EngineProperties properties;
    private final AtomicReference<Process> processRef = new AtomicReference<>();
    private volatile int port = -1;

    public EngineProcess(EngineProperties properties) {
        this.properties = properties;
    }

    /** 启动引擎并等待握手。重复调用直接复用已就绪的端口。 */
    public synchronized int ensureStarted() {
        Process alive = processRef.get();
        if (alive != null && alive.isAlive() && port > 0) {
            return port;
        }
        stopQuietly();
        startProcess();
        return port;
    }

    public int getPort() {
        if (port <= 0) {
            throw new EngineUnavailableException("引擎尚未启动。");
        }
        return port;
    }

    public boolean isRunning() {
        Process p = processRef.get();
        return p != null && p.isAlive() && port > 0;
    }

    private void startProcess() {
        Path entry = resolveEntry();
        if (!Files.isRegularFile(entry)) {
            throw new EngineUnavailableException("找不到引擎入口：" + entry);
        }
        Path workingDir = resolveWorkingDir(entry);
        List<String> command = List.of(properties.getCommand(), entry.toString());

        ProcessBuilder builder = new ProcessBuilder(command);
        builder.directory(workingDir.toFile());
        builder.environment().put("ZHANTU_DATA_DIR",
                Paths.get(properties.getDataDir()).toAbsolutePath().normalize().toString());
        builder.environment().put("ZHANTU_IDLE_EVICT_MINUTES", String.valueOf(properties.getIdleEvictMinutes()));
        builder.redirectErrorStream(false);

        Process process;
        try {
            process = builder.start();
        } catch (IOException ex) {
            throw new EngineUnavailableException("无法启动引擎进程：" + ex.getMessage(), ex);
        }
        processRef.set(process);
        forwardStderr(process);

        int discovered = awaitHandshake(process);
        this.port = discovered;
        log.info("引擎已就绪，端口 {}（入口 {}）", discovered, entry);
    }

    private Path resolveWorkingDir(Path entry) {
        Path cursor = entry.getParent();
        for (int i = 0; i < 4 && cursor != null; i++) {
            if (Files.isRegularFile(cursor.resolve("package.json")) || Files.isDirectory(cursor.resolve("legacy-web"))) {
                return cursor;
            }
            cursor = cursor.getParent();
        }
        Path fallback = entry.getParent() != null && entry.getParent().getParent() != null
                ? entry.getParent().getParent().getParent()
                : null;
        return fallback != null ? fallback : Paths.get(".").toAbsolutePath().normalize();
    }

    /** 入口路径可能是相对仓库根的，统一解析为绝对路径。 */
    private Path resolveEntry() {
        Path raw = Paths.get(properties.getEntry());
        if (raw.isAbsolute()) {
            return raw.normalize();
        }
        // 相对路径以当前工作目录为基准；maven 在 zhantu-server/ 下运行时能直接命中 ../engine-service/...
        return raw.toAbsolutePath().normalize();
    }

    private int awaitHandshake(Process process) {
        long deadline = System.currentTimeMillis() + properties.getStartupTimeoutMs();
        try {
            BufferedReader reader = new BufferedReader(
                    new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8));
            String line;
            while (System.currentTimeMillis() < deadline) {
                if (!process.isAlive()) {
                    throw new EngineUnavailableException("引擎进程在握手前退出，退出码 " + process.exitValue());
                }
                if (reader.ready() && (line = reader.readLine()) != null) {
                    if (line.startsWith(READY_PREFIX)) {
                        int portFound = parsePort(line.substring(READY_PREFIX.length()));
                        forwardStdout(reader);
                        return portFound;
                    }
                    log.debug("引擎输出：{}", line);
                    continue;
                }
                Thread.sleep(25);
            }
            throw new EngineUnavailableException(
                    "引擎握手超时（" + properties.getStartupTimeoutMs() + " ms）");
        } catch (IOException ex) {
            throw new EngineUnavailableException("读取引擎输出失败：" + ex.getMessage(), ex);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new EngineUnavailableException("等待引擎握手时被中断。", ex);
        }
    }

    private void forwardStdout(BufferedReader reader) {
        Thread thread = new Thread(() -> {
            try (reader) {
                String line;
                while ((line = reader.readLine()) != null) {
                    log.debug("[engine-out] {}", line);
                }
            } catch (IOException ignored) {
                // 进程关闭时流会中断，属正常情况
            }
        }, "engine-stdout");
        thread.setDaemon(true);
        thread.start();
    }

    private int parsePort(String json) {
        java.util.regex.Matcher matcher = java.util.regex.Pattern
                .compile("\"port\"\\s*:\\s*(\\d+)")
                .matcher(json);
        if (!matcher.find()) {
            throw new EngineUnavailableException("握手内容无法解析：" + json);
        }
        return Integer.parseInt(matcher.group(1));
    }

    private void forwardStderr(Process process) {
        Thread thread = new Thread(() -> {
            try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(process.getErrorStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    log.debug("[engine] {}", line);
                }
            } catch (IOException ignored) {
                // 进程关闭时流会中断，属正常情况
            }
        }, "engine-stderr");
        thread.setDaemon(true);
        thread.start();
    }

    @PreDestroy
    public synchronized void shutdown() {
        stopQuietly();
    }

    private void stopQuietly() {
        Process process = processRef.getAndSet(null);
        port = -1;
        if (process == null) {
            return;
        }
        process.destroy();
        try {
            if (!process.waitFor(3, TimeUnit.SECONDS)) {
                process.destroyForcibly();
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            process.destroyForcibly();
        }
        log.info("引擎进程已停止");
    }
}
