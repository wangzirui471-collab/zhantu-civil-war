package com.zhantu.cli.commands;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.cli.client.ZhantuApiClient;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 开局命令：创建新战局并自动保存为当前默认会话。
 */
@Command(name = "new", mixinStandardHelpOptions = true, description = "创建一局新战棋并设为当前默认战局")
public class NewCommand extends CliCommandBase {

    @Option(names = {"--era"}, defaultValue = "civil", description = "时代：civil（国共内战）/ ww2 / korea / grand")
    private String era;

    @Option(names = {"--scenario"}, defaultValue = "war1946", description = "剧本编号（默认 war1946）")
    private String scenario;

    @Option(names = {"--side"}, defaultValue = "ccp", description = "玩家阵营：ccp 或 roc")
    private String side;

    @Option(names = {"--difficulty"}, defaultValue = "normal", description = "难度：normal / hard / devil")
    private String difficulty;

    @Option(names = {"--history-mode"}, defaultValue = "dynamic", description = "历史模式：historical 或 dynamic")
    private String historyMode;

    @Option(names = {"--goal"}, defaultValue = "mainland", description = "胜利目标：mainland 或 all")
    private String goal;

    @Option(names = {"--scope"}, description = "指挥范围：national 或 theater")
    private String scope;

    @Option(names = {"--area"}, description = "战区编号")
    private String area;

    @Option(names = {"--prep-days"}, description = "战前筹备天数")
    private Integer prepDays;

    @Override
    protected int execute(ZhantuApiClient api) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("era", era);
        body.put("scenarioId", scenario);
        body.put("side", side);
        body.put("difficulty", difficulty);
        body.put("historyMode", historyMode);
        body.put("goal", goal);
        if (scope != null) {
            body.put("scope", scope);
        }
        if (area != null) {
            body.put("area", area);
        }
        if (prepDays != null) {
            body.put("prepDays", prepDays);
        }

        ZhantuApiClient.ApiResult res = api.post("/games", body);
        JsonNode data = res.data();
        String id = data.path("id").asText();
        contextStore().save(id, resolveServer());

        printResult(api, res, () -> {
            JsonNode summary = data.path("summary");
            JsonNode sideLabels = summary.path("sideLabels");
            String ccpLabel = sideLabels.path("ccp").asText("共产党");
            String rocLabel = sideLabels.path("roc").asText("国民政府");
            System.out.println("已开局：" + id);
            System.out.println("  时代/剧本：" + data.path("era").asText(era) + " / " + text(summary, "scenarioId", scenario));
            System.out.println("  开局日期：" + text(summary, "date", "-") + "    我方：" + text(summary, "playerLabel", sideName(side)));
            System.out.println("  城镇对比：" + ccpLabel + " " + summary.path("cities").path("ccp").asInt()
                    + " 座  vs  " + rocLabel + " " + summary.path("cities").path("roc").asInt() + " 座");
        });
        return 0;
    }
}
