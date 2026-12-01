package com.zhantu.cli.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 本地会话上下文存储（默认 ~/.zhantu/context.json）。
 * 记录最近一次建局或切换的战局编号与服务端地址，避免每条命令重复传参。
 */
public class SessionContextStore {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private final Path file;

    public SessionContextStore(String customPath) {
        if (customPath != null && !customPath.isBlank()) {
            this.file = Paths.get(customPath).toAbsolutePath().normalize();
        } else {
            String env = System.getenv("ZHANTU_CONTEXT");
            if (env != null && !env.isBlank()) {
                this.file = Paths.get(env).toAbsolutePath().normalize();
            } else {
                this.file = Paths.get(System.getProperty("user.home"), ".zhantu", "context.json");
            }
        }
    }

    public SessionContext load() {
        if (!Files.isRegularFile(file)) {
            return new SessionContext(null, null);
        }
        try {
            JsonNode node = MAPPER.readTree(Files.readString(file, StandardCharsets.UTF_8));
            String gameId = node.path("gameId").isTextual() ? node.get("gameId").asText() : null;
            String server = node.path("server").isTextual() ? node.get("server").asText() : null;
            return new SessionContext(gameId, server);
        } catch (IOException ex) {
            return new SessionContext(null, null);
        }
    }

    public void save(String gameId, String server) {
        try {
            Path parent = file.getParent();
            if (parent != null) {
                Files.createDirectories(parent);
            }
            Map<String, Object> payload = new LinkedHashMap<>();
            if (gameId != null) {
                payload.put("gameId", gameId);
            }
            if (server != null) {
                payload.put("server", server);
            }
            Path tmp = file.resolveSibling(file.getFileName() + ".tmp");
            Files.writeString(tmp, MAPPER.writerWithDefaultPrettyPrinter().writeValueAsString(payload), StandardCharsets.UTF_8);
            Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException ex) {
            throw new CliException(1, "无法写入本地会话上下文：" + ex.getMessage());
        }
    }

    public record SessionContext(String gameId, String server) {
    }
}
