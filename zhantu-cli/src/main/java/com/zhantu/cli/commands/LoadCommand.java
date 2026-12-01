package com.zhantu.cli.commands;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.cli.client.ZhantuApiClient;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;

/**
 * 载入命名存档槽并恢复会话。
 */
@Command(name = "load", mixinStandardHelpOptions = true, description = "载入指定命名存档槽并恢复为当前战局")
public class LoadCommand extends CliCommandBase {

    @Option(names = {"--slot"}, required = true, description = "要载入的存档槽名称")
    private String slot;

    @Override
    protected int execute(ZhantuApiClient api) {
        String id = resolveGameId();
        ZhantuApiClient.ApiResult res = api.post("/games/" + id + "/saves/" + ZhantuApiClient.encodeSegment(slot) + "/load", null);
        JsonNode d = res.data();
        String restoredId = text(d, "sessionId", id);
        contextStore().save(restoredId, resolveServer());

        printResult(api, res, () -> {
            JsonNode summary = d.path("summary");
            System.out.println("已载入存档【" + text(d, "slotName", slot) + "】"
                    + "  |  战局：" + restoredId
                    + "  |  日期：" + text(summary, "date", "-"));
        });
        return 0;
    }
}
