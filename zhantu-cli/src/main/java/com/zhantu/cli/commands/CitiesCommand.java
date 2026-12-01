package com.zhantu.cli.commands;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.cli.client.ZhantuApiClient;
import com.zhantu.cli.render.TableRenderer;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 分页列出战局中的城镇归属与地形。
 */
@Command(name = "cities", mixinStandardHelpOptions = true, description = "分页查询城镇列表（支持按归属方与战区过滤）")
public class CitiesCommand extends CliCommandBase {

    @Option(names = {"--side"}, description = "归属阵营过滤：ccp 或 roc")
    private String side;

    @Option(names = {"--region"}, description = "战区过滤，如 northeast / north / east")
    private String region;

    @Option(names = {"--page"}, defaultValue = "0", description = "页码（从 0 开始）")
    private int page;

    @Option(names = {"--size"}, defaultValue = "20", description = "每页条数（默认 20，上限 500）")
    private int size;

    @Override
    protected int execute(ZhantuApiClient api) {
        String id = resolveGameId();
        Map<String, Object> query = new LinkedHashMap<>();
        if (side != null) {
            query.put("side", side);
        }
        if (region != null) {
            query.put("region", region);
        }
        query.put("page", page);
        query.put("size", size);

        ZhantuApiClient.ApiResult res = api.get("/games/" + id + "/cities", query);
        JsonNode data = res.data();

        printResult(api, res, () -> {
            List<String> headers = List.of("编号", "名称", "战区", "地形", "战略价值", "控制方");
            List<List<String>> rows = new ArrayList<>();
            for (JsonNode c : data.path("items")) {
                rows.add(List.of(
                        text(c, "id", "-"),
                        text(c, "name", "-"),
                        text(c, "region", "-"),
                        text(c, "terrain", "-"),
                        String.valueOf(c.path("value").asInt(0)),
                        sideName(text(c, "owner", ""))
                ));
            }
            boolean[] right = {false, false, false, false, true, false};
            System.out.print(TableRenderer.render(headers, rows, right));
            System.out.println("第 " + (data.path("page").asInt(0) + 1) + "/" + data.path("totalPages").asInt(1)
                    + " 页，共 " + data.path("total").asInt(0) + " 座城镇。");
        });
        return 0;
    }
}
