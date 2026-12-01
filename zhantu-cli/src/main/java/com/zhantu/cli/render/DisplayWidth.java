package com.zhantu.cli.render;

/**
 * 终端显示宽度计算（支持中日韩全角字符与常见图标宽字符）。
 * 解决中文表格按字符串长度对齐时错位的问题。
 */
public final class DisplayWidth {

    private DisplayWidth() {
    }

    public static int widthOf(String text) {
        if (text == null || text.isEmpty()) {
            return 0;
        }
        int width = 0;
        for (int i = 0; i < text.length(); ) {
            int cp = text.codePointAt(i);
            i += Character.charCount(cp);
            width += charWidth(cp);
        }
        return width;
    }

    public static int charWidth(int cp) {
        if (cp < 32 || (cp >= 0x7F && cp < 0xA0)) {
            return 0;
        }
        int type = Character.getType(cp);
        if (type == Character.NON_SPACING_MARK || type == Character.ENCLOSING_MARK || type == Character.FORMAT) {
            return 0;
        }
        if (isWide(cp)) {
            return 2;
        }
        return 1;
    }

    private static boolean isWide(int cp) {
        return (cp >= 0x1100 && cp <= 0x115F)
                || cp == 0x2329 || cp == 0x232A
                || (cp >= 0x2E80 && cp <= 0xA4CF && cp != 0x303F)
                || (cp >= 0xAC00 && cp <= 0xD7A3)
                || (cp >= 0xF900 && cp <= 0xFAFF)
                || (cp >= 0xFE10 && cp <= 0xFE19)
                || (cp >= 0xFE30 && cp <= 0xFE6F)
                || (cp >= 0xFF00 && cp <= 0xFF60)
                || (cp >= 0xFFE0 && cp <= 0xFFE6)
                || (cp >= 0x1F300 && cp <= 0x1FAFF)
                || (cp >= 0x20000 && cp <= 0x3FFFD);
    }

    public static String padRight(String text, int targetWidth) {
        String safe = text == null ? "" : text;
        int gap = targetWidth - widthOf(safe);
        return gap <= 0 ? safe : safe + " ".repeat(gap);
    }

    public static String padLeft(String text, int targetWidth) {
        String safe = text == null ? "" : text;
        int gap = targetWidth - widthOf(safe);
        return gap <= 0 ? safe : " ".repeat(gap) + safe;
    }

    public static String truncate(String text, int maxWidth) {
        if (text == null || maxWidth <= 0) {
            return "";
        }
        if (widthOf(text) <= maxWidth) {
            return text;
        }
        StringBuilder out = new StringBuilder();
        int used = 0;
        int limit = Math.max(0, maxWidth - 1);
        for (int i = 0; i < text.length(); ) {
            int cp = text.codePointAt(i);
            int w = charWidth(cp);
            if (used + w > limit) {
                break;
            }
            out.appendCodePoint(cp);
            used += w;
            i += Character.charCount(cp);
        }
        return out + "…";
    }
}
