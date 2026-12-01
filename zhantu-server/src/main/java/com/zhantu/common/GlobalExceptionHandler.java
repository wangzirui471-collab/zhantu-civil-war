package com.zhantu.common;

import com.zhantu.bridge.EngineTimeoutException;
import com.zhantu.bridge.EngineUnavailableException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.util.stream.Collectors;

/**
 * 全局异常处理。所有异常都收敛成 {@link Result}，HTTP 状态码由 {@link ErrorCode} 决定。
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<Result<Void>> handleBusiness(BusinessException ex) {
        return build(ex.getErrorCode(), ex.getMessage());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Result<Void>> handleValidation(MethodArgumentNotValidException ex) {
        String detail = ex.getBindingResult().getFieldErrors().stream()
                .map(this::describeFieldError)
                .collect(Collectors.joining("；"));
        return build(ErrorCode.PARAM_INVALID, detail.isEmpty() ? "参数校验失败。" : detail);
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<Result<Void>> handleMissingParam(MissingServletRequestParameterException ex) {
        return build(ErrorCode.PARAM_INVALID, "缺少参数：" + ex.getParameterName());
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<Result<Void>> handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
        return build(ErrorCode.PARAM_INVALID, "参数类型不正确：" + ex.getName());
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Result<Void>> handleUnreadable(HttpMessageNotReadableException ex) {
        return build(ErrorCode.BAD_REQUEST, "请求体不是合法 JSON。");
    }

    @ExceptionHandler(EngineTimeoutException.class)
    public ResponseEntity<Result<Void>> handleEngineTimeout(EngineTimeoutException ex) {
        log.warn("引擎调用超时：{}", ex.getMessage());
        return build(ErrorCode.ENGINE_TIMEOUT, ex.getMessage());
    }

    @ExceptionHandler(EngineUnavailableException.class)
    public ResponseEntity<Result<Void>> handleEngineUnavailable(EngineUnavailableException ex) {
        log.error("引擎不可用：{}", ex.getMessage());
        return build(ErrorCode.ENGINE_UNAVAILABLE, ex.getMessage());
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Result<Void>> handleOther(Exception ex) {
        log.error("未预期的服务端错误", ex);
        return build(ErrorCode.INTERNAL, "服务端处理失败，请查看日志。");
    }

    private String describeFieldError(FieldError error) {
        return error.getField() + " " + error.getDefaultMessage();
    }

    private ResponseEntity<Result<Void>> build(ErrorCode errorCode, String message) {
        HttpStatus status = errorCode.getHttpStatus();
        return ResponseEntity.status(status).body(Result.fail(errorCode, message));
    }
}
