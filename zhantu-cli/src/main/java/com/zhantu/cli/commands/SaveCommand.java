package com.zhantu.cli.commands;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.cli.client.ZhantuApiClient;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;

import java.util.Map;

/**
 * 保存命名存档槽。
 */
@Command(name = "save", mixinStandardHelpOptions = true, description = "将当前战局保存为命名存档（快照写盘，元数据入库）")
public class SaveCommand extends CliCommandBase {

    @Option(names = {"--slot"}, required = true, description = "存档槽名称，例如：锦州前夜")
    private String slot;

    @Override
    protected int execute(ZhantuApiClient api) {
        String id = resolveGameId();
        ZhantuApiClient.ApiResult res = api.post("/games/" + id + "/saves", Map.of("slotName", slot));
        JsonNode d = res.data();
        printResult(api, res, () -> {
            System.out.println("已保存存档【" + text(d, "slotName", slot) + "】"
                    + "  |  日期：" + text(d, "gameDate", "-")
                    + "  |  控制城镇：" + d.path("ownedCities").asInt(0)
                    + "  |  大小：" + d.path("bytes").asLong(0) + " 字节");
        });
        return 0;
    }
}
