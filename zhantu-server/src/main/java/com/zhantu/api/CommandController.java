package com.zhantu.api;

import com.zhantu.api.dto.CommandRequest;
import com.zhantu.api.dto.OrderRequest;
import com.zhantu.api.vo.CommandResponse;
import com.zhantu.common.Result;
import com.zhantu.service.CommandService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 通用命令网关与单兵下令接口。
 */
@Tag(name = "命令", description = "通用引擎命令网关与单支部队下令/预览")
@RestController
@RequestMapping("/api/v1/games/{id}")
public class CommandController {

    private final CommandService commandService;

    public CommandController(CommandService commandService) {
        this.commandService = commandService;
    }

    @Operation(summary = "执行引擎指令", description = "通过白名单网关转发至引擎，返回 tracked/untracked 标记")
    @PostMapping("/commands/{name}")
    public Result<CommandResponse> execute(@PathVariable String id,
                                           @PathVariable String name,
                                           @RequestBody(required = false) CommandRequest request) {
        List<Object> args = request == null ? List.of() : request.argsOrEmpty();
        return Result.ok(commandService.execute(id, name, args));
    }

    @Operation(summary = "单支部队下令")
    @PostMapping("/orders")
    public Result<Map<String, Object>> order(@PathVariable String id,
                                             @Valid @RequestBody OrderRequest request) {
        return Result.ok(commandService.order(id, request));
    }

    @Operation(summary = "预览部队全部可行命令")
    @GetMapping("/orders/preview/{unitId}")
    public Result<Map<String, Object>> previewUnit(@PathVariable String id,
                                                   @PathVariable String unitId) {
        return Result.ok(commandService.previewUnitOrders(id, unitId));
    }

    @Operation(summary = "预览单条命令")
    @PostMapping("/orders/preview")
    public Result<Map<String, Object>> previewOrder(@PathVariable String id,
                                                    @Valid @RequestBody OrderRequest request) {
        return Result.ok(commandService.previewOrder(id, request));
    }
}
