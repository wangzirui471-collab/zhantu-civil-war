package com.zhantu.cli;

import com.zhantu.cli.commands.CitiesCommand;
import com.zhantu.cli.commands.CommandGatewayCommand;
import com.zhantu.cli.commands.DeleteSaveCommand;
import com.zhantu.cli.commands.LoadCommand;
import com.zhantu.cli.commands.LogCommand;
import com.zhantu.cli.commands.NewCommand;
import com.zhantu.cli.commands.OrderCommand;
import com.zhantu.cli.commands.PlanCommand;
import com.zhantu.cli.commands.SaveCommand;
import com.zhantu.cli.commands.SavesCommand;
import com.zhantu.cli.commands.StatusCommand;
import com.zhantu.cli.commands.StepCommand;
import com.zhantu.cli.commands.UnitsCommand;
import picocli.CommandLine;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;
import picocli.CommandLine.ScopeType;

import java.io.PrintStream;
import java.nio.charset.StandardCharsets;

/**
 * 战图 · 统一战区 命令行入口。
 */
@Command(
        name = "zhantu",
        mixinStandardHelpOptions = true,
        version = "战图命令行客户端 1.0.0",
        description = "战图 · 统一战区命令行客户端（支持全角表格与 --json 原始输出）",
        subcommands = {
                NewCommand.class,
                StatusCommand.class,
                UnitsCommand.class,
                CitiesCommand.class,
                OrderCommand.class,
                StepCommand.class,
                PlanCommand.class,
                CommandGatewayCommand.class,
                LogCommand.class,
                SaveCommand.class,
                SavesCommand.class,
                LoadCommand.class,
                DeleteSaveCommand.class
        }
)
public class ZhantuCli implements Runnable {

    @Option(names = {"--json"}, scope = ScopeType.INHERIT, description = "按后端原始 Result 结构输出 JSON")
    public boolean json;

    @Option(names = {"--server"}, scope = ScopeType.INHERIT, description = "后端服务地址（默认 http://127.0.0.1:8080）")
    public String server;

    @Option(names = {"--game"}, scope = ScopeType.INHERIT, description = "指定战局会话编号（默认读取最近一次上下文）")
    public String gameId;

    @Option(names = {"--context"}, scope = ScopeType.INHERIT, description = "指定本地会话上下文文件路径")
    public String contextPath;

    @Override
    public void run() {
        CommandLine.usage(this, System.out);
    }

    public static void main(String[] args) {
        System.setOut(new PrintStream(System.out, true, StandardCharsets.UTF_8));
        System.setErr(new PrintStream(System.err, true, StandardCharsets.UTF_8));
        int exitCode = new CommandLine(new ZhantuCli()).execute(args);
        System.exit(exitCode);
    }
}
