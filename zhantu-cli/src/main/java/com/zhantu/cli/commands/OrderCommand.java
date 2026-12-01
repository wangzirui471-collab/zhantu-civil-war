package com.zhantu.cli.commands;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.cli.client.CliException;
import com.zhantu.cli.client.ZhantuApiClient;
import com.zhantu.cli.render.TableRenderer;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;
import picocli.CommandLine.Parameters;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 单支部队下令或预览可行命令。
 */
@Command(name = "order", mixinStandardHelpOptions = true, description = "向单支部队下令，或使用 --preview 预览可行目标")
public class OrderCommand extends CliCommandBase {

    @Option(names = {"--preview"}, description = "仅预览该部队全部可行目标与命令耗时")
    private boolean preview;

    @Parameters(index = "0", description = "部队编号")
    private String unitId;

    @Parameters(index = "1", arity = "0..1", description = "命令类型（如 advance / move / defend / entrench / rest）")
    private String type;

    @Parameters(index = "2", arity = "0..1", description = "目标城镇编号（部分就地命令可省略）")
    private String target;

    @Override
    protected int execute(ZhantuApiClient api) {
        String id = resolveGameId();
        if (preview) {
            ZhantuApiClient.ApiResult res = api.get("/games/" + id + "/orders/preview/" + ZhantuApiClient.encodeSegment(unitId));
            printResult(api, res, () -> renderPreview(res.data()));
            return 0;
        }
        if (type == null || type.isBlank()) {
            throw new CliException(1, "请指定命令类型（例如：zhantu order " + unitId + " advance jinzhou），或使用 --preview 预览。");
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("unitId", unitId);
        body.put("type", type);
        if (target != null && !target.isBlank()) {
            body.put("target", target);
        }
        ZhantuApiClient.ApiResult res = api.post("/games/" + id + "/orders", body);
        printResult(api, res, () -> {
            System.out.println("已下达命令：" + unitId + " -> " + type + (target != null ? "（目标：" + target + "）" : ""));
        });
        return 0;
    }

    private void renderPreview(JsonNode mapNode) {
        List<String> headers = List.of("目标城镇", "可行命令", "预计耗时(天)", "说明");
        List<List<String>> rows = new ArrayList<>();
        Iterator<Map.Entry<String, JsonNode>> cities = mapNode.fields();
        while (cities.hasNext()) {
            Map.Entry<String, JsonNode> cityEntry = cities.next();
            String cityId = cityEntry.getKey();
            Iterator<Map.Entry<String, JsonNode>> modes = cityEntry.getValue().fields();
            while (modes.hasNext()) {
                Map.Entry<String, JsonNode> modeEntry = modes.next();
                JsonNode info = modeEntry.getValue();
                if (!info.path("ok").asBoolean(false)) {
                    continue;
                }
                rows.add(List.of(
                        cityId,
                        modeEntry.getKey(),
                        String.valueOf(info.path("days").asInt(0)),
                        info.hasNonNull("route") ? info.get("route").toString() : "-"
                ));
                if (rows.size() >= 30) {
                    break;
                }
            }
            if (rows.size() >= 30) {
                break;
            }
        }
        if (rows.isEmpty()) {
            System.out.println("该部队当前没有可执行的机动/进攻目标。");
            return;
        }
        boolean[] right = {false, false, true, false};
        System.out.print(TableRenderer.render(headers, rows, right));
    }
}
