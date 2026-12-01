package com.zhantu.api;

import com.zhantu.api.dto.CreateGameRequest;
import com.zhantu.api.dto.StepRequest;
import com.zhantu.api.vo.CreateGameResponse;
import com.zhantu.api.vo.GameSummaryVo;
import com.zhantu.common.Result;
import com.zhantu.service.GameService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 战局会话与推进入口。
 */
@Tag(name = "战局", description = "建局、推进、摘要与只读查询")
@RestController
@RequestMapping("/api/v1/games")
public class GameController {

    private final GameService gameService;

    public GameController(GameService gameService) {
        this.gameService = gameService;
    }

    @Operation(summary = "建局", description = "创建一局战棋，返回会话 ID 与开局摘要")
    @PostMapping
    public Result<CreateGameResponse> create(@Valid @RequestBody CreateGameRequest request) {
        return Result.ok(gameService.create(request));
    }

    @Operation(summary = "战局摘要", description = "字段固定的强类型视图，不返回完整战局状态")
    @GetMapping("/{id}")
    public Result<GameSummaryVo> summary(@PathVariable String id) {
        return Result.ok(gameService.summaryVo(id));
    }

    @Operation(summary = "列出全部会话")
    @GetMapping
    public Result<List<?>> list() {
        return Result.ok(gameService.list());
    }

    @Operation(summary = "释放会话")
    @DeleteMapping("/{id}")
    public Result<Map<String, Object>> destroy(@PathVariable String id) {
        return Result.ok(gameService.destroy(id));
    }

    @Operation(summary = "推进时间", description = "按天推进战局，返回新日期、胜负状态与本日新增战报")
    @PostMapping("/{id}/step")
    public Result<Map<String, Object>> step(@PathVariable String id,
                                            @Valid @RequestBody StepRequest request) {
        return Result.ok(gameService.step(id, request.daysOrDefault()));
    }

    @Operation(summary = "部队列表", description = "分页查询，可按阵营与城镇过滤")
    @GetMapping("/{id}/units")
    public Result<Map<String, Object>> units(@PathVariable String id,
                                             @RequestParam(required = false) String side,
                                             @RequestParam(required = false) String city,
                                             @RequestParam(required = false) Integer page,
                                             @RequestParam(required = false) Integer size,
                                             @RequestParam(required = false) Boolean includeChildren) {
        java.util.Map<String, Object> query = new java.util.LinkedHashMap<>();
        putIfPresent(query, "side", side);
        putIfPresent(query, "city", city);
        putIfPresent(query, "page", page);
        putIfPresent(query, "size", size);
        putIfPresent(query, "includeChildren", includeChildren);
        return Result.ok(gameService.units(id, query));
    }

    @Operation(summary = "城镇列表", description = "分页查询，可按归属方与战区过滤")
    @GetMapping("/{id}/cities")
    public Result<Map<String, Object>> cities(@PathVariable String id,
                                              @RequestParam(required = false) String side,
                                              @RequestParam(required = false) String region,
                                              @RequestParam(required = false) Integer page,
                                              @RequestParam(required = false) Integer size) {
        java.util.Map<String, Object> query = new java.util.LinkedHashMap<>();
        putIfPresent(query, "side", side);
        putIfPresent(query, "region", region);
        putIfPresent(query, "page", page);
        putIfPresent(query, "size", size);
        return Result.ok(gameService.cities(id, query));
    }

    @Operation(summary = "战报增量", description = "since 传上次拿到的 next 值即可只取新增")
    @GetMapping("/{id}/logs")
    public Result<Map<String, Object>> logs(@PathVariable String id,
                                            @RequestParam(required = false) Integer since,
                                            @RequestParam(required = false) Integer limit) {
        java.util.Map<String, Object> query = new java.util.LinkedHashMap<>();
        putIfPresent(query, "since", since);
        putIfPresent(query, "limit", limit);
        return Result.ok(gameService.logs(id, query));
    }

    private void putIfPresent(Map<String, Object> target, String key, Object value) {
        if (value != null) {
            target.put(key, value);
        }
    }
}
