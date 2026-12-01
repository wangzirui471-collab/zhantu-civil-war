package com.zhantu.api;

import com.zhantu.api.dto.CreatePlanRequest;
import com.zhantu.api.dto.DelegatePlanRequest;
import com.zhantu.api.dto.UpdatePlanRequest;
import com.zhantu.api.vo.PlanPreviewVo;
import com.zhantu.api.vo.PlanVo;
import com.zhantu.common.Result;
import com.zhantu.service.PlanService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 作战计划 9 端点：创建、修改、查询、预览、执行、暂停、委任与撤销。
 */
@Tag(name = "作战计划", description = "多部队作战计划的创建、预览、执行、暂停、委任与撤销")
@RestController
@RequestMapping("/api/v1/games/{id}/plans")
public class PlanController {

    private final PlanService planService;

    public PlanController(PlanService planService) {
        this.planService = planService;
    }

    @Operation(summary = "列出全部作战计划")
    @GetMapping
    public Result<List<PlanVo>> list(@PathVariable String id) {
        return Result.ok(planService.list(id));
    }

    @Operation(summary = "查询单个作战计划")
    @GetMapping("/{planId}")
    public Result<PlanVo> get(@PathVariable String id, @PathVariable String planId) {
        return Result.ok(planService.get(id, planId));
    }

    @Operation(summary = "创建作战计划")
    @PostMapping
    public Result<PlanVo> create(@PathVariable String id,
                                 @Valid @RequestBody CreatePlanRequest request) {
        return Result.ok(planService.create(id, request));
    }

    @Operation(summary = "修改作战计划")
    @PutMapping("/{planId}")
    public Result<PlanVo> update(@PathVariable String id,
                                 @PathVariable String planId,
                                 @Valid @RequestBody UpdatePlanRequest request) {
        return Result.ok(planService.update(id, planId, request));
    }

    @Operation(summary = "预览作战计划", description = "返回每支部队的拟下达命令、路线耗时或不可执行原因")
    @GetMapping("/{planId}/preview")
    public Result<PlanPreviewVo> preview(@PathVariable String id, @PathVariable String planId) {
        return Result.ok(planService.preview(id, planId));
    }

    @Operation(summary = "执行作战计划")
    @PostMapping("/{planId}/execute")
    public Result<Map<String, Object>> execute(@PathVariable String id, @PathVariable String planId) {
        return Result.ok(planService.execute(id, planId));
    }

    @Operation(summary = "暂停作战计划")
    @PostMapping("/{planId}/pause")
    public Result<Map<String, Object>> pause(@PathVariable String id, @PathVariable String planId) {
        return Result.ok(planService.pause(id, planId));
    }

    @Operation(summary = "委任或取消委任作战计划")
    @PostMapping("/{planId}/delegate")
    public Result<Map<String, Object>> delegate(@PathVariable String id,
                                                @PathVariable String planId,
                                                @RequestBody(required = false) DelegatePlanRequest request) {
        boolean delegated = request == null || request.delegatedOrDefault();
        return Result.ok(planService.delegate(id, planId, delegated));
    }

    @Operation(summary = "撤销作战计划")
    @DeleteMapping("/{planId}")
    public Result<Map<String, Object>> remove(@PathVariable String id, @PathVariable String planId) {
        return Result.ok(planService.remove(id, planId));
    }
}
