package com.zhantu.cli.render;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DisplayWidthTest {

    @Test
    void calculatesFullAndHalfWidth() {
        assertEquals(4, DisplayWidth.widthOf("abcd"));
        assertEquals(4, DisplayWidth.widthOf("锦州"));
        assertEquals(8, DisplayWidth.widthOf("锦州abc1"));
        assertEquals("锦州  ", DisplayWidth.padRight("锦州", 6));
        assertEquals("  12", DisplayWidth.padLeft("12", 4));
    }

    @Test
    void rendersAlignedChineseTable() {
        String out = TableRenderer.render(
                List.of("名称", "数量"),
                List.of(
                        List.of("东北野战军", "120000"),
                        List.of("一纵", "8500")
                ),
                new boolean[]{false, true}
        );
        String[] lines = out.stripTrailing().split("\n");
        assertEquals(4, lines.length);
        assertEquals(DisplayWidth.widthOf(lines[0]), DisplayWidth.widthOf(lines[2]));
        assertEquals(DisplayWidth.widthOf(lines[2]), DisplayWidth.widthOf(lines[3]));
        assertTrue(lines[3].endsWith("  8500"));
    }
}
