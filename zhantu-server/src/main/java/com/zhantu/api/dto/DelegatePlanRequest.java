package com.zhantu.api.dto;

/**
 * 委任/取消委任作战计划请求。
 */
public record DelegatePlanRequest(Boolean delegated) {
    public boolean delegatedOrDefault() {
        return delegated == null || delegated;
    }
}
