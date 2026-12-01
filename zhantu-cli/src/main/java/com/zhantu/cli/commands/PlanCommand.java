package com.zhantu.cli.commands;

import com.fasterxml.jackson.databind.JsonNode;
import com.zhantu.cli.client.ZhantuApiClient;
import com.zhantu.cli.render.TableRenderer;
import picocli.CommandLine;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;
import picocli.CommandLine.Parameters;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 作战计划管理命令组。
 */
@Command(
        name = "plan",
        mixinStandardHelpOptions = true,
        description = "作战计划管理（创建、列表、预览、执行、暂停、委任、撤销）",
        subcommands = {
                PlanCommand.Create.class,
                PlanCommand.ListCmd.class,
                PlanCommand.Preview.class,
                PlanCommand.Execute.class,
                PlanCommand.Pause.class,
                PlanCommand.Delegate.class,
                PlanCommand.Remove.class
        }
)
public class PlanCommand implements Runnable {

    @picocli.CommandLine.ParentCommand
    public Object parent;

    @Override
    public void run() {
        CommandLine.usage(this, System.out);
    }

    @Command(name = "create", mixinStandardHelpOptions = true, description = "创建多部队作战计划")
    public static class Create extends CliCommandBase {

        @Option(names = {"--units"}, required = true, description = "编入部队编号，逗号分隔")
        private String units;

        @Option(names = {"--target"}, required = true, description = "目标城镇编号")
        private String target;

        @Option(names = {"--mode"}, defaultValue = "advance", description = "作战方式：advance / siege / intercept / support / defend / entrench / rest / move")
        private String mode;

        @Option(names = {"--stance"}, defaultValue = "spearhead", description = "作战决心：spearhead / hold / push / fallback")
        private String stance;

        @Option(names = {"--name"}, description = "计划名称")
        private String name;

        @Option(names = {"--line"}, description = "战线城镇编号，逗号分隔")
        private String line;

        @Option(names = {"--front"}, description = "集结城镇编号")
        private String front;

        @Override
        protected int execute(ZhantuApiClient api) {
            String id = resolveGameId();
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("units", splitCsv(units));
            body.put("target", target);
            body.put("mode", mode);
            body.put("stance", stance);
            if (name != null) {
                body.put("name", name);
            }
            if (line != null && !line.isBlank()) {
                body.put("line", splitCsv(line));
            }
            if (front != null && !front.isBlank()) {
                body.put("front", front);
            }
            ZhantuApiClient.ApiResult res = api.post("/games/" + id + "/plans", body);
            JsonNode p = res.data();
            printResult(api, res, () -> {
                System.out.println("已创建作战计划：" + text(p, "id", "-")
                        + "  |  " + text(p, "name", "-")
                        + "  |  状态：" + text(p, "status", "-"));
            });
            return 0;
        }
    }

    @Command(name = "list", mixinStandardHelpOptions = true, description = "列出当前战局全部作战计划")
    public static class ListCmd extends CliCommandBase {

        @Override
        protected int execute(ZhantuApiClient api) {
            String id = resolveGameId();
            ZhantuApiClient.ApiResult res = api.get("/games/" + id + "/plans");
            printResult(api, res, () -> {
                List<String> headers = List.of("计划编号", "名称", "方式", "决心", "目标", "部队数", "状态", "委任");
                List<List<String>> rows = new ArrayList<>();
                for (JsonNode p : res.data()) {
                    rows.add(List.of(
                            text(p, "id", "-"),
                            text(p, "name", "-"),
                            text(p, "mode", "-"),
                            text(p, "stance", "-"),
                            text(p, "target", "-"),
                            String.valueOf(p.path("units").size()),
                            text(p, "status", "-"),
                            p.path("delegated").asBoolean(false) ? "是" : "否"
                    ));
                }
                if (rows.isEmpty()) {
                    System.out.println("当前尚无作战计划。");
                    return;
                }
                boolean[] right = {false, false, false, false, false, true, false, false};
                System.out.print(TableRenderer.render(headers, rows, right));
            });
            return 0;
        }
    }

    @Command(name = "preview", mixinStandardHelpOptions = true, description = "预览作战计划（含各部队预计命令或不可执行原因）")
    public static class Preview extends CliCommandBase {

        @Parameters(index = "0", description = "作战计划编号")
        private String planId;

        @Override
        protected int execute(ZhantuApiClient api) {
            String id = resolveGameId();
            ZhantuApiClient.ApiResult res = api.get("/games/" + id + "/plans/" + ZhantuApiClient.encodeSegment(planId) + "/preview");
            JsonNode d = res.data();
            printResult(api, res, () -> {
                System.out.println("预览结果：" + (d.path("ok").asBoolean(false) ? "可执行" : "当前不可执行")
                        + "  |  就绪：" + d.path("ready").asInt(0) + "/" + d.path("total").asInt(0)
                        + "  |  最长耗时：" + d.path("days").asInt(0) + " 天");
                List<String> headers = List.of("部队编号", "可执行", "命令", "目标", "耗时(天)", "说明/原因");
                List<List<String>> rows = new ArrayList<>();
                for (JsonNode row : d.path("rows")) {
                    boolean ok = row.path("ok").asBoolean(false);
                    rows.add(List.of(
                            text(row, "unitId", "-"),
                            ok ? "是" : "否",
                            text(row, "type", "-"),
                            text(row, "target", "-"),
                            row.hasNonNull("days") ? String.valueOf(row.get("days").asInt()) : "-",
                            ok ? (row.hasNonNull("route") ? row.get("route").toString() : "就绪")
                                    : text(row, "error", "不可执行")
                    ));
                }
                boolean[] right = {false, false, false, false, true, false};
                System.out.print(TableRenderer.render(headers, rows, right));
            });
            return 0;
        }
    }

    @Command(name = "execute", mixinStandardHelpOptions = true, description = "执行指定作战计划")
    public static class Execute extends CliCommandBase {

        @Parameters(index = "0", description = "作战计划编号")
        private String planId;

        @Override
        protected int execute(ZhantuApiClient api) {
            String id = resolveGameId();
            ZhantuApiClient.ApiResult res = api.post("/games/" + id + "/plans/" + ZhantuApiClient.encodeSegment(planId) + "/execute", null);
            printResult(api, res, () -> {
                int applied = res.data().path("applied").size();
                int skipped = res.data().path("skipped").size();
                System.out.println("已执行计划 " + planId + "：下令 " + applied + " 支部队，跳过 " + skipped + " 支。");
            });
            return 0;
        }
    }

    @Command(name = "pause", mixinStandardHelpOptions = true, description = "暂停指定作战计划")
    public static class Pause extends CliCommandBase {

        @Parameters(index = "0", description = "作战计划编号")
        private String planId;

        @Override
        protected int execute(ZhantuApiClient api) {
            String id = resolveGameId();
            ZhantuApiClient.ApiResult res = api.post("/games/" + id + "/plans/" + ZhantuApiClient.encodeSegment(planId) + "/pause", null);
            printResult(api, res, () -> System.out.println("已暂停计划 " + planId + "（停止 " + res.data().path("stopped").asInt(0) + " 支部队）。"));
            return 0;
        }
    }

    @Command(name = "delegate", mixinStandardHelpOptions = true, description = "委任或取消委任作战计划")
    public static class Delegate extends CliCommandBase {

        @Parameters(index = "0", description = "作战计划编号")
        private String planId;

        @Option(names = {"--off"}, description = "取消委任")
        private boolean off;

        @Override
        protected int execute(ZhantuApiClient api) {
            String id = resolveGameId();
            boolean delegated = !off;
            ZhantuApiClient.ApiResult res = api.post(
                    "/games/" + id + "/plans/" + ZhantuApiClient.encodeSegment(planId) + "/delegate",
                    Map.of("delegated", delegated));
            printResult(api, res, () -> System.out.println("计划 " + planId + (delegated ? " 已委任司令员。" : " 已取消委任。")));
            return 0;
        }
    }

    @Command(name = "remove", mixinStandardHelpOptions = true, description = "撤销指定作战计划")
    public static class Remove extends CliCommandBase {

        @Parameters(index = "0", description = "作战计划编号")
        private String planId;

        @Override
        protected int execute(ZhantuApiClient api) {
            String id = resolveGameId();
            ZhantuApiClient.ApiResult res = api.delete("/games/" + id + "/plans/" + ZhantuApiClient.encodeSegment(planId));
            printResult(api, res, () -> System.out.println("已撤销计划 " + planId + "。"));
            return 0;
        }
    }

    private static List<String> splitCsv(String raw) {
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }
}
