package com.zhantu.cli.commands;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.cli.client.ZhantuApiClient;
import picocli.CommandLine.Command;
import picocli.CommandLine.Parameters;

import java.util.Map;

/**
 * 按天推进战局。
 */
@Command(name = "step", mixinStandardHelpOptions = true, description = "按天推进战局（默认推进 1 天）")
public class StepCommand extends CliCommandBase {

    @Parameters(index = "0", defaultValue = "1", description = "推进天数（1 到 365）")
    private int days;

    @Override
    protected int execute(ZhantuApiClient api) {
        String id = resolveGameId();
        ZhantuApiClient.ApiResult res = api.post("/games/" + id + "/step", Map.of("days", days));
        JsonNode data = res.data();

        printResult(api, res, () -> {
            System.out.println("推进完成：当前日期 " + text(data, "date", "-")
                    + "  |  战报总条数：" + data.path("logLength").asInt(0));
            if (!data.path("winner").isNull()) {
                System.out.println("战局已分胜负：" + data.path("winner").asText());
            } else if (data.path("ceasefire").asBoolean(false)) {
                System.out.println("双方已达成停战。");
            }
            JsonNode newLogs = data.path("newLogs");
            if (newLogs.isArray() && !newLogs.isEmpty()) {
                System.out.println("新增战报（" + newLogs.size() + " 条）：");
                for (JsonNode entry : newLogs) {
                    System.out.println("  [" + text(entry, "date", "-") + "] " + text(entry, "text", ""));
                }
            }
        });
        return 0;
    }
}
