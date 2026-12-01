package com.zhantu.cli.commands;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.cli.client.ZhantuApiClient;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 增量查看战报。
 */
@Command(name = "log", mixinStandardHelpOptions = true, description = "增量查看战局战报")
public class LogCommand extends CliCommandBase {

    @Option(names = {"--since"}, defaultValue = "0", description = "起始序号（默认 0）")
    private int since;

    @Option(names = {"--limit"}, defaultValue = "30", description = "最多返回条数（默认 30）")
    private int limit;

    @Override
    protected int execute(ZhantuApiClient api) {
        String id = resolveGameId();
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("since", since);
        query.put("limit", limit);
        ZhantuApiClient.ApiResult res = api.get("/games/" + id + "/logs", query);
        JsonNode data = res.data();

        printResult(api, res, () -> {
            JsonNode items = data.path("items");
            if (!items.isArray() || items.isEmpty()) {
                System.out.println("暂无新增战报（总计 " + data.path("total").asInt(0) + " 条）。");
                return;
            }
            for (JsonNode item : items) {
                System.out.println("[" + text(item, "date", "-") + "] " + text(item, "text", ""));
            }
            System.out.println("--- 下一序号 next=" + data.path("next").asInt(0)
                    + " / 总计 " + data.path("total").asInt(0) + " 条 ---");
        });
        return 0;
    }
}
