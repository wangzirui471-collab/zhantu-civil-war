package com.zhantu.bridge;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhantu.common.BusinessException;
import com.zhantu.common.ErrorCode;
import com.zhantu.config.EngineProperties;
import org.springframework.http.HttpRequest;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

/**
 * 引擎 RPC 客户端。
 *
 * 引擎返回体形如 {@code {"ok":true,"data":...}} 或
 * {@code {"ok":false,"code":"PARAM_INVALID","error":"..."}}。
 * 这里把失败分支统一翻译成 {@link BusinessException}，
 * 且【原样透传中文错误消息】——那些消息是玩法反馈，CLI 要直接展示。
 */
@Component
public class EngineBridge {

    private final EngineProcess process;
    private final EngineProperties properties;
    private final ObjectMapper objectMapper;
    private volatile RestClient client;
    private volatile int clientPort = -1;

    public EngineBridge(EngineProcess process, EngineProperties properties, ObjectMapper objectMapper) {
        this.process = process;
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    public JsonNode get(String path) {
        return get(path, null);
    }

    public JsonNode get(String path, Map<String, ?> query) {
        RestClient rest = buildClient();
        return call(() -> rest.get()
                .uri(builder -> {
                    builder.path(path);
                    if (query != null) {
                        query.forEach((key, value) -> {
                            if (value != null) {
                                builder.queryParam(key, value);
                            }
                        });
                    }
                    return builder.build();
                })
                .exchange(this::readResponse));
    }

    public JsonNode post(String path, Object body) {
        RestClient rest = buildClient();
        return call(() -> {
            RestClient.RequestBodySpec spec = rest.post().uri(path).contentType(MediaType.APPLICATION_JSON);
            if (body != null) {
                spec.body(body);
            }
            return spec.exchange(this::readResponse);
        });
    }

    public JsonNode put(String path, Object body) {
        RestClient rest = buildClient();
        return call(() -> {
            RestClient.RequestBodySpec spec = rest.put().uri(path).contentType(MediaType.APPLICATION_JSON);
            if (body != null) {
                spec.body(body);
            }
            return spec.exchange(this::readResponse);
        });
    }

    public JsonNode delete(String path) {
        return delete(path, null);
    }

    public JsonNode delete(String path, Map<String, ?> query) {
        RestClient rest = buildClient();
        return call(() -> rest.delete()
                .uri(builder -> {
                    builder.path(path);
                    if (query != null) {
                        query.forEach((key, value) -> {
                            if (value != null) {
                                builder.queryParam(key, value);
                            }
                        });
                    }
                    return builder.build();
                })
                .exchange(this::readResponse));
    }

    /** 原样取回响应体（用于导出存档；遇到非 2xx 错误响应时按业务异常拦截）。 */
    public String getRaw(String path) {
        RestClient rest = buildClient();
        try {
            Response captured = rest.get().uri(path)
                    .accept(MediaType.APPLICATION_JSON)
                    .exchange(this::readResponse);
            if (!captured.status().is2xxSuccessful()) {
                JsonNode root;
                try {
                    root = objectMapper.readTree(captured.raw());
                } catch (Exception ex) {
                    throw new EngineUnavailableException("导出失败，引擎返回异常状态 " + captured.status().value() + "：" + truncate(captured.raw()), ex);
                }
                String engineCode = root.path("code").asText("");
                String message = root.path("error").asText(root.path("message").asText("导出存档失败。"));
                throw translate(engineCode, message, captured.status());
            }
            return captured.raw();
        } catch (ResourceAccessException ex) {
            throw new EngineTimeoutException("引擎调用超时：" + path, ex);
        }
    }

    @FunctionalInterface
    private interface EngineCall {
        Response perform();
    }

    /** 引擎原始响应：状态码 + 原始文本。 */
    private record Response(HttpStatusCode status, String raw) {
    }

    private Response readResponse(HttpRequest request, ClientHttpResponse response) throws IOException {
        String text = new String(response.getBody().readAllBytes(), StandardCharsets.UTF_8);
        return new Response(response.getStatusCode(), text);
    }

    private JsonNode call(EngineCall engineCall) {
        Response response;
        try {
            response = engineCall.perform();
        } catch (ResourceAccessException ex) {
            throw new EngineTimeoutException("引擎调用超时或不可达。", ex);
        }

        JsonNode root;
        try {
            root = objectMapper.readTree(response.raw());
        } catch (Exception ex) {
            throw new EngineUnavailableException("引擎返回了无法解析的内容：" + truncate(response.raw()), ex);
        }

        if (root.path("ok").asBoolean(false)) {
            return root.path("data");
        }

        String engineCode = root.path("code").asText("");
        String message = root.path("error").asText(root.path("message").asText("引擎未提供错误信息。"));
        throw translate(engineCode, message, response.status());
    }

    private BusinessException translate(String engineCode, String message, HttpStatusCode status) {
        return switch (engineCode) {
            case "SESSION_NOT_FOUND" -> new BusinessException(ErrorCode.SESSION_NOT_FOUND, message);
            case "NOT_FOUND" -> new BusinessException(ErrorCode.NOT_FOUND, message);
            case "PARAM_INVALID" -> new BusinessException(ErrorCode.PARAM_INVALID, message);
            case "ENGINE_REJECTED" -> new BusinessException(ErrorCode.ENGINE_REJECTED, message);
            default -> status.value() >= 500
                    ? new BusinessException(ErrorCode.ENGINE_UNAVAILABLE, message)
                    : new BusinessException(ErrorCode.PARAM_INVALID, message);
        };
    }

    private RestClient buildClient() {
        int port = process.ensureStarted();
        RestClient current = client;
        if (current != null && clientPort == port) {
            return current;
        }
        synchronized (this) {
            int latestPort = process.ensureStarted();
            if (client == null || clientPort != latestPort) {
                SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
                factory.setConnectTimeout(Duration.ofMillis(properties.getCallTimeoutMs()));
                factory.setReadTimeout(Duration.ofMillis(properties.getCallTimeoutMs()));
                client = RestClient.builder()
                        .baseUrl("http://127.0.0.1:" + latestPort)
                        .requestFactory(factory)
                        .build();
                clientPort = latestPort;
            }
            return client;
        }
    }

    private String truncate(String text) {
        if (text == null) {
            return "";
        }
        return text.length() <= 200 ? text : text.substring(0, 200) + "…";
    }
}
