package com.zhantu.api;

import com.zhantu.common.Result;
import com.zhantu.service.CatalogService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 静态目录：剧本、城镇、部队、将领、派系、事件、历史节点。
 * 这些数据不随战局变化，可按需分页拉取。
 */
@Tag(name = "目录", description = "剧本、元数据与静态数据定义")
@RestController
@RequestMapping("/api/v1/catalog")
public class CatalogController {

    private final CatalogService catalogService;

    public CatalogController(CatalogService catalogService) {
        this.catalogService = catalogService;
    }

    @Operation(summary = "可用时代", description = "civil / ww2 / korea / grand")
    @GetMapping("/eras")
    public Result<List<?>> eras() {
        return Result.ok(catalogService.eras());
    }

    @Operation(summary = "引擎元数据", description = "国策树、科技线、师编制、内阁等静态表")
    @GetMapping("/metadata")
    public Result<Map<String, Object>> metadata(
            @Parameter(description = "时代，默认 civil") @RequestParam(required = false) String era) {
        return Result.ok(catalogService.metadata(era));
    }

    @Operation(summary = "剧本列表", description = "含日期、战区、物资系数与占位部队说明")
    @GetMapping("/scenarios")
    public Result<List<?>> scenarios(@RequestParam(required = false) String era) {
        return Result.ok(catalogService.scenarios(era));
    }

    @Operation(summary = "城镇目录", description = "711 座城镇定义，支持按战区、地形与关键词过滤")
    @GetMapping("/cities")
    public Result<Map<String, Object>> cities(
            @RequestParam(required = false) String era,
            @RequestParam(required = false) String region,
            @RequestParam(required = false) String terrain,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("region", region);
        query.put("terrain", terrain);
        query.put("search", search);
        query.put("page", page);
        query.put("size", size);
        return Result.ok(catalogService.cities(era, query));
    }

    @Operation(summary = "部队定义目录", description = "125 支部队的编制、装备与史料来源")
    @GetMapping("/units")
    public Result<Map<String, Object>> units(
            @RequestParam(required = false) String era,
            @RequestParam(required = false) String side,
            @RequestParam(required = false) String group,
            @RequestParam(required = false) String area,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("side", side);
        query.put("group", group);
        query.put("area", area);
        query.put("search", search);
        query.put("page", page);
        query.put("size", size);
        return Result.ok(catalogService.units(era, query));
    }

    @Operation(summary = "将领目录", description = "含履历、照片与史料出处")
    @GetMapping("/leaders")
    public Result<Map<String, Object>> leaders(
            @RequestParam(required = false) String era,
            @RequestParam(required = false) String side,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("side", side);
        query.put("page", page);
        query.put("size", size);
        return Result.ok(catalogService.leaders(era, query));
    }

    @Operation(summary = "地方派系目录")
    @GetMapping("/groups")
    public Result<Map<String, Object>> groups(
            @RequestParam(required = false) String era,
            @RequestParam(required = false) String side,
            @RequestParam(required = false) String region,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("side", side);
        query.put("region", region);
        query.put("page", page);
        query.put("size", size);
        return Result.ok(catalogService.groups(era, query));
    }

    @Operation(summary = "历史事件目录", description = "支持按日期区间、城镇与阵营过滤")
    @GetMapping("/events")
    public Result<Map<String, Object>> events(
            @RequestParam(required = false) String era,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String side,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("from", from);
        query.put("to", to);
        query.put("city", city);
        query.put("side", side);
        query.put("page", page);
        query.put("size", size);
        return Result.ok(catalogService.events(era, query));
    }

    @Operation(summary = "历史节点目录", description = "可在指定日期直接开局的史实入口")
    @GetMapping("/checkpoints")
    public Result<Map<String, Object>> checkpoints(
            @RequestParam(required = false) String era,
            @RequestParam(required = false) String scenarioId,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("scenarioId", scenarioId);
        query.put("page", page);
        query.put("size", size);
        return Result.ok(catalogService.checkpoints(era, query));
    }
}
