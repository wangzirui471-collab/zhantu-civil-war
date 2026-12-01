package com.zhantu.cli.client;

import java.util.ArrayList;
import java.util.List;

/**
 * 解析逗号分隔的命令参数：
 * 支持布尔值（true/false）、整数、小数与字符串；用单/双引号包裹时强制保留为字符串。
 */
public final class CommandArgsParser {

    private CommandArgsParser() {
    }

    public static List<Object> parse(String raw) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        List<Object> result = new ArrayList<>();
        StringBuilder token = new StringBuilder();
        char quote = 0;
        boolean quoted = false;

        for (int i = 0; i < raw.length(); i++) {
            char ch = raw.charAt(i);
            if (quote != 0) {
                if (ch == quote) {
                    quote = 0;
                } else {
                    token.append(ch);
                }
                continue;
            }
            if ((ch == '"' || ch == '\'') && token.length() == 0) {
                quote = ch;
                quoted = true;
                continue;
            }
            if (ch == ',') {
                result.add(convert(token.toString(), quoted));
                token.setLength(0);
                quoted = false;
                continue;
            }
            token.append(ch);
        }
        result.add(convert(token.toString(), quoted));
        return result;
    }

    private static Object convert(String value, boolean quoted) {
        if (quoted) {
            return value;
        }
        String trimmed = value.trim();
        if ("true".equalsIgnoreCase(trimmed)) {
            return Boolean.TRUE;
        }
        if ("false".equalsIgnoreCase(trimmed)) {
            return Boolean.FALSE;
        }
        if ("null".equalsIgnoreCase(trimmed)) {
            return null;
        }
        if (trimmed.matches("-?\\d+")) {
            try {
                long n = Long.parseLong(trimmed);
                if (n >= Integer.MIN_VALUE && n <= Integer.MAX_VALUE) {
                    return (int) n;
                }
                return n;
            } catch (NumberFormatException ignored) {
                return trimmed;
            }
        }
        if (trimmed.matches("-?\\d+\\.\\d+")) {
            try {
                return Double.parseDouble(trimmed);
            } catch (NumberFormatException ignored) {
                return trimmed;
            }
        }
        return trimmed;
    }
}
