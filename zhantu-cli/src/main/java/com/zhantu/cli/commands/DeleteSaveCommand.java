package com.zhantu.cli.commands;

import com.zhantu.cli.client.ZhantuApiClient;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;

/**
 * 删除命名存档槽。
 */
@Command(name = "delete-save", mixinStandardHelpOptions = true, description = "删除指定的命名存档槽及磁盘快照文件")
public class DeleteSaveCommand extends CliCommandBase {

    @Option(names = {"--slot"}, required = true, description = "要删除的存档槽名称")
    private String slot;

    @Override
    protected int execute(ZhantuApiClient api) {
        String id = resolveGameId();
        ZhantuApiClient.ApiResult res = api.delete("/games/" + id + "/saves/" + ZhantuApiClient.encodeSegment(slot));
        printResult(api, res, () -> System.out.println("已删除存档槽【" + slot + "】。"));
        return 0;
    }
}
