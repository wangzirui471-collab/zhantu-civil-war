package com.zhantu.cli.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.StringJoiner;

/**
 * 面向后端服务的接口客户端。
 * 始终保留服务端返回的原始 JSON，便于 --json 模式直接输出。
 */
public class ZhantuApiClient {

    private static final int CODE_ENGINE_REJECTED = 40901;

    private final String baseUrl;
    private final HttpClient http;
    private final ObjectMapper mapper;

    public ZhantuApiClient(String serverUrl) {
        String trimmed = (serverUrl == null || serverUrl.isBlank())
                ? "http://127.0.0.1:8080"
                : serverUrl.trim().replaceAll("/+$", "");
        this.baseUrl = trimmed.endsWith("/api/v1") ? trimmed : trimmed + "/api/v1";
        this.http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        this.mapper = new ObjectMapper();
    }

    public ApiResult get(String path) {
        return get(path, null);
    }

    public ApiResult get(String path, Map<String, ?> query) {
        return send("GET", buildUri(path, query), null);
    }

    public ApiResult post(String path, Object body) {
        return send("POST", buildUri(path, null), body);
    }

    public ApiResult put(String path, Object body) {
        return send("PUT", buildUri(path, null), body);
    }

    public ApiResult delete(String path) {
        return send("DELETE", buildUri(path, null), null);
    }

    public static String encodeSegment(String segment) {
        return URLEncoder.encode(segment, StandardCharsets.UTF_8).replace("+", "%20");
    }

    public String prettyJson(JsonNode node) {
        try {
            return mapper.writerWithDefaultPrettyPrinter().writeValueAsString(node);
        } catch (IOException ex) {
            return String.valueOf(node);
        }
    }

    private URI buildUri(String path, Map<String, ?> query) {
        StringBuilder url = new StringBuilder(baseUrl);
        if (!path.startsWith("/")) {
            url.append('/');
        }
        url.append(path);
        if (query != null && !query.isEmpty()) {
            StringJoiner joiner = new StringJoiner("&");
            query.forEach((key, value) -> {
                if (value != null && !String.valueOf(value).isEmpty()) {
                    joiner.add(encodeQuery(key) + "=" + encodeQuery(String.valueOf(value)));
                }
            });
            if (joiner.length() > 0) {
                url.append('?').append(joiner);
            }
        }
        return URI.create(url.toString());
    }

    private static String encodeQuery(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private ApiResult send(String method, URI uri, Object body) {
        HttpRequest.Builder builder = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(60))
                .header("Accept", "application/json");
        try {
            if (body != null) {
                String json = mapper.writeValueAsString(body);
                builder.header("Content-Type", "application/json; charset=utf-8");
                builder.method(method, HttpRequest.BodyPublishers.ofString(json, StandardCharsets.UTF_8));
            } else {
                builder.method(method, HttpRequest.BodyPublishers.noBody());
            }
            HttpResponse<String> response = http.send(builder.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            JsonNode root = parseRoot(response.body(), response.statusCode());
            int code = root.path("code").asInt(-1);
            if (code == 0) {
                return new ApiResult(root, root.path("data"));
            }
            String message = root.path("message").asText("服务端未返回错误说明。");
            if (code == CODE_ENGINE_REJECTED || response.statusCode() == 409) {
                throw new CliException(CliException.EXIT_ENGINE_REJECTED, message, true, root);
            }
            throw new CliException(1, message, false, root);
        } catch (CliException ex) {
            throw ex;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new CliException(1, "请求被中断。");
        } catch (IOException ex) {
            throw new CliException(1, "无法连接战图服务（" + baseUrl + "）：" + ex.getMessage());
        }
    }

    private JsonNode parseRoot(String raw, int status) {
        try {
            return mapper.readTree(raw);
        } catch (IOException ex) {
            throw new CliException(1, "服务端返回非格式数据（状态码 " + status + "）："
                    + (raw.length() > 160 ? raw.substring(0, 160) + "…" : raw));
        }
    }

    public record ApiResult(JsonNode raw, JsonNode data) {
    }
}
