package com.zhantu.cli.commands;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.cli.client.ZhantuApiClient;
import com.zhantu.cli.render.DisplayWidth;
import com.zhantu.cli.render.TableRenderer;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 分页列出战局中的部队。
 */
@Command(name = "units", mixinStandardHelpOptions = true, description = "分页查询部队列表（支持按阵营与所在城镇过滤）")
public class UnitsCommand extends CliCommandBase {

    @Option(names = {"--side"}, description = "阵营过滤：ccp 或 roc")
    private String side;

    @Option(names = {"--city"}, description = "所在城镇编号过滤")
    private String city;

    @Option(names = {"--page"}, defaultValue = "0", description = "页码（从 0 开始）")
    private int page;

    @Option(names = {"--size"}, defaultValue = "20", description = "每页条数（默认 20，上限 500）")
    private int size;

    @Option(names = {"--include-children"}, description = "是否包含下属师团")
    private boolean includeChildren;

    @Override
    protected int execute(ZhantuApiClient api) {
        String id = resolveGameId();
        Map<String, Object> query = new LinkedHashMap<>();
        if (side != null) {
            query.put("side", side);
        }
        if (city != null) {
            query.put("city", city);
        }
        query.put("page", page);
        query.put("size", size);
        if (includeChildren) {
            query.put("includeChildren", true);
        }

        ZhantuApiClient.ApiResult res = api.get("/games/" + id + "/units", query);
        JsonNode data = res.data();

        printResult(api, res, () -> {
            List<String> headers = List.of("编号", "名称", "阵营", "驻地", "兵力", "组织度", "士气", "当前命令");
            List<List<String>> rows = new ArrayList<>();
            for (JsonNode u : data.path("items")) {
                String orderText = "-";
                JsonNode order = u.get("order");
                if (order != null && !order.isNull()) {
                    orderText = text(order, "type", "-")
                            + (order.hasNonNull("target") ? " → " + order.get("target").asText() : "");
                }
                rows.add(List.of(
                        text(u, "id", "-"),
                        DisplayWidth.truncate(text(u, "name", "-"), 26),
                        sideName(text(u, "side", "")),
                        text(u, "city", "-"),
                        String.valueOf(u.path("strength").asInt(0)),
                        String.valueOf(u.path("org").asInt(0)),
                        String.valueOf(u.path("morale").asInt(0)),
                        orderText
                ));
            }
            boolean[] right = {false, false, false, false, true, true, true, false};
            System.out.print(TableRenderer.render(headers, rows, right));
            System.out.println("第 " + (data.path("page").asInt(0) + 1) + "/" + data.path("totalPages").asInt(1)
                    + " 页，共 " + data.path("total").asInt(0) + " 支部队。");
        });
        return 0;
    }
}
