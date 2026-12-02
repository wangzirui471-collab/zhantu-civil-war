package com.zhantu.cli.commands;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.cli.client.ZhantuApiClient;
import com.zhantu.cli.render.TableRenderer;
import picocli.CommandLine.Command;

import java.util.List;

/**
 * 查看当前战局总览。
 */
@Command(name = "status", mixinStandardHelpOptions = true, description = "查看当前战局总览（日期、城数、兵力、经济与计划数）")
public class StatusCommand extends CliCommandBase {

    @Override
    protected int execute(ZhantuApiClient api) {
        String id = resolveGameId();
        ZhantuApiClient.ApiResult res = api.get("/games/" + id);
        JsonNode s = res.data();

        printResult(api, res, () -> {
            System.out.println("战局：" + text(s, "id", id)
                    + "  |  日期：" + text(s, "date", "-")
                    + "  |  我方：" + text(s, "playerLabel", sideName(text(s, "player", ""))));
            System.out.println("剧本：" + text(s, "scenarioId", "-")
                    + "  |  难度：" + text(s, "difficulty", "-")
                    + "  |  胜负：" + (s.path("winner").isNull() ? "交战中" : s.path("winner").asText())
                    + (s.path("ceasefire").asBoolean(false) ? "（已停战）" : ""));
            System.out.println("计划数：" + s.path("plans").asInt(0) + "  |  战报条数：" + s.path("logLength").asInt(0));
            System.out.println();

            List<String> headers = List.of("阵营", "城镇", "直属部队", "总兵力", "粮食", "军械", "人力", "财政", "战争支持");
            JsonNode sideLabels = s.path("sideLabels");
            String ccpLabel = sideLabels.path("ccp").asText("共产党");
            String rocLabel = sideLabels.path("roc").asText("国民政府");
            List<List<String>> rows = List.of(
                    sideRow(s, "ccp", ccpLabel),
                    sideRow(s, "roc", rocLabel)
            );
            boolean[] right = {false, true, true, true, true, true, true, true, true};
            System.out.print(TableRenderer.render(headers, rows, right));
        });
        return 0;
    }

    private List<String> sideRow(JsonNode s, String side, String label) {
        JsonNode eco = s.path("economy").path(side);
        return List.of(
                label,
                String.valueOf(s.path("cities").path(side).asInt(0)),
                String.valueOf(s.path("units").path(side).asInt(0)),
                String.valueOf(s.path("strength").path(side).asInt(0)),
                String.valueOf(eco.path("food").asInt(0)),
                String.valueOf(eco.path("arms").asInt(0)),
                String.valueOf(eco.path("manpower").asInt(0)),
                String.valueOf(eco.path("treasury").asInt(0)),
                String.valueOf(s.path("warSupport").path(side).asInt(0))
        );
    }
}
