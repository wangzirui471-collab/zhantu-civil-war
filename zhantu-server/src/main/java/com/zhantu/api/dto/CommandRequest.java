package com.zhantu.api.dto;

import java.util.List;

/**
 * 通用命令网关请求。
 */
public record CommandRequest(List<Object> args) {
    public List<Object> argsOrEmpty() {
        return args == null ? List.of() : args;
    }
}
