package com.zhantu.cli.commands;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.cli.client.ZhantuApiClient;
import com.zhantu.cli.render.TableRenderer;
import picocli.CommandLine.Command;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

/**
 * 列出当前战局的持久化存档清单。
 */
@Command(name = "saves", mixinStandardHelpOptions = true, description = "列出当前战局的所有命名存档槽")
public class SavesCommand extends CliCommandBase {

    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    @Override
    protected int execute(ZhantuApiClient api) {
        String id = resolveGameId();
        ZhantuApiClient.ApiResult res = api.get("/games/" + id + "/saves");
        printResult(api, res, () -> {
            List<String> headers = List.of("存档槽", "时代", "战局日期", "阵营", "城镇数", "大小(字节)", "保存时间");
            List<List<String>> rows = new ArrayList<>();
            for (JsonNode s : res.data()) {
                long savedAt = s.path("savedAt").asLong(0);
                String timeText = savedAt > 0
                        ? FMT.format(Instant.ofEpochMilli(savedAt).atZone(ZoneId.systemDefault()))
                        : "-";
                rows.add(List.of(
                        text(s, "slotName", "-"),
                        text(s, "era", "-"),
                        text(s, "gameDate", "-"),
                        sideName(text(s, "player", "")),
                        String.valueOf(s.path("ownedCities").asInt(0)),
                        String.valueOf(s.path("bytes").asLong(0)),
                        timeText
                ));
            }
            if (rows.isEmpty()) {
                System.out.println("当前战局暂无已保存的存档槽。");
                return;
            }
            boolean[] right = {false, false, false, false, true, true, false};
            System.out.print(TableRenderer.render(headers, rows, right));
        });
        return 0;
    }
}
