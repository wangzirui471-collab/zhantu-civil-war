package com.zhantu.cli.render;

import java.util.ArrayList;
import java.util.List;

/**
 * 终端表格渲染器，按全角字符显示宽度自动对齐各列。
 */
public final class TableRenderer {

    private TableRenderer() {
    }

    public static String render(List<String> headers, List<List<String>> rows) {
        return render(headers, rows, new boolean[headers.size()]);
    }

    public static String render(List<String> headers, List<List<String>> rows, boolean[] rightAlign) {
        int cols = headers.size();
        int[] widths = new int[cols];
        for (int c = 0; c < cols; c++) {
            widths[c] = DisplayWidth.widthOf(headers.get(c));
        }
        List<List<String>> safeRows = new ArrayList<>(rows.size());
        for (List<String> row : rows) {
            List<String> normalized = new ArrayList<>(cols);
            for (int c = 0; c < cols; c++) {
                String cell = c < row.size() && row.get(c) != null ? row.get(c) : "";
                normalized.add(cell);
                widths[c] = Math.max(widths[c], DisplayWidth.widthOf(cell));
            }
            safeRows.add(normalized);
        }

        StringBuilder sb = new StringBuilder();
        appendRow(sb, headers, widths, new boolean[cols]);
        appendDivider(sb, widths);
        for (List<String> row : safeRows) {
            appendRow(sb, row, widths, rightAlign);
        }
        return sb.toString();
    }

    private static void appendRow(StringBuilder sb, List<String> cells, int[] widths, boolean[] rightAlign) {
        for (int c = 0; c < widths.length; c++) {
            if (c > 0) {
                sb.append("  ");
            }
            boolean right = c < rightAlign.length && rightAlign[c];
            sb.append(right
                    ? DisplayWidth.padLeft(cells.get(c), widths[c])
                    : DisplayWidth.padRight(cells.get(c), widths[c]));
        }
        sb.append('\n');
    }

    private static void appendDivider(StringBuilder sb, int[] widths) {
        for (int c = 0; c < widths.length; c++) {
            if (c > 0) {
                sb.append("  ");
            }
            sb.append("─".repeat(Math.max(1, widths[c])));
        }
        sb.append('\n');
    }
}
