package com.zhantu.cli.commands;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.cli.client.CommandArgsParser;
import com.zhantu.cli.client.ZhantuApiClient;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;
import picocli.CommandLine.Parameters;

import java.util.List;
import java.util.Map;

/**
 * 通用引擎命令网关：调用已登记白名单内的任意引擎指令。
 */
@Command(name = "command", mixinStandardHelpOptions = true, description = "通过命令网关执行引擎指令（如修工事、研究科技、战场外交等）")
public class CommandGatewayCommand extends CliCommandBase {

    @Parameters(index = "0", description = "引擎指令名（如 buildFort / setNightMode / artilleryFire）")
    private String name;

    @Option(names = {"--args"}, defaultValue = "", description = "逗号分隔的参数列表，如 jinan,trench")
    private String args;

    @Override
    protected int execute(ZhantuApiClient api) {
        String id = resolveGameId();
        List<Object> parsedArgs = CommandArgsParser.parse(args);
        ZhantuApiClient.ApiResult res = api.post(
                "/games/" + id + "/commands/" + ZhantuApiClient.encodeSegment(name),
                Map.of("args", parsedArgs));
        JsonNode data = res.data();

        printResult(api, res, () -> {
            boolean tracked = data.path("tracked").asBoolean(false);
            boolean untracked = data.path("untracked").asBoolean(false);
            System.out.println("指令已执行：" + name + "（可撤销/回放：" + (tracked ? "是" : "否") + "）");
            if (untracked) {
                System.out.println("注意：此操作无法撤销或回放。");
            }
            JsonNode result = data.get("result");
            if (result != null && !result.isNull()) {
                System.out.println("返回结果：" + api.prettyJson(result));
            }
        });
        return 0;
    }
}
