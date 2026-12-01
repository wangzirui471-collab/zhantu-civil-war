package com.zhantu.cli.commands;

import com.zhantu.cli.ZhantuCli;
import com.zhantu.cli.client.CliException;
import com.zhantu.cli.client.SessionContextStore;
import com.zhantu.cli.client.ZhantuApiClient;
import picocli.CommandLine.ParentCommand;

import java.util.concurrent.Callable;

/**
 * 子命令公共基类：统一处理上下文解析、JSON 开关与友好中文错误展示。
 */
public abstract class CliCommandBase implements Callable<Integer> {

    @ParentCommand
    protected Object parent;

    protected ZhantuCli root() {
        Object cur = parent;
        while (cur != null && !(cur instanceof ZhantuCli)) {
            if (cur instanceof CliCommandBase base) {
                cur = base.parent;
            } else if (cur instanceof PlanCommand planCmd) {
                cur = planCmd.parent;
            } else {
                break;
            }
        }
        return cur instanceof ZhantuCli cli ? cli : null;
    }

    protected SessionContextStore contextStore() {
        ZhantuCli r = root();
        return new SessionContextStore(r == null ? null : r.contextPath);
    }

    protected String resolveServer() {
        ZhantuCli r = root();
        if (r != null && r.server != null && !r.server.isBlank()) {
            return r.server;
        }
        String env = System.getenv("ZHANTU_SERVER");
        if (env != null && !env.isBlank()) {
            return env;
        }
        String saved = contextStore().load().server();
        return (saved != null && !saved.isBlank()) ? saved : "http://127.0.0.1:8080";
    }

    protected String resolveGameId() {
        ZhantuCli r = root();
        if (r != null && r.gameId != null && !r.gameId.isBlank()) {
            return r.gameId;
        }
        String saved = contextStore().load().gameId();
        if (saved == null || saved.isBlank()) {
            throw new CliException(1, "尚未选中任何战局，请先执行 zhantu new 开局，或传入 --game 指定战局编号。");
        }
        return saved;
    }

    protected boolean isJson() {
        ZhantuCli r = root();
        return r != null && r.json;
    }

    protected ZhantuApiClient client() {
        return new ZhantuApiClient(resolveServer());
    }

    @Override
    public Integer call() {
        ZhantuApiClient api = client();
        try {
            return execute(api);
        } catch (CliException ex) {
            if (isJson() && ex.getRawResult() != null) {
                System.out.println(api.prettyJson(ex.getRawResult()));
            } else if (ex.isEngineRejected()) {
                System.err.println("提示：" + ex.getMessage());
            } else {
                System.err.println("失败：" + ex.getMessage());
            }
            return ex.getExitCode();
        }
    }

    protected abstract int execute(ZhantuApiClient api);

    protected void printResult(ZhantuApiClient api, ZhantuApiClient.ApiResult result, Runnable humanRenderer) {
        if (isJson()) {
            System.out.println(api.prettyJson(result.raw()));
        } else {
            humanRenderer.run();
        }
    }

    protected static String sideName(String side) {
        if ("ccp".equals(side)) {
            return "共产党";
        }
        if ("roc".equals(side)) {
            return "国民政府";
        }
        return side == null ? "-" : side;
    }

    protected static String text(com.fasterxml.jackson.databind.JsonNode node, String field, String fallback) {
        if (node == null) {
            return fallback;
        }
        var v = node.get(field);
        return (v == null || v.isNull() || v.asText().isEmpty()) ? fallback : v.asText();
    }
}
