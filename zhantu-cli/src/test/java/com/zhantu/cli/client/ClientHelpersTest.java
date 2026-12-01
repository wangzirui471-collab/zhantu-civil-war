package com.zhantu.cli.client;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class ClientHelpersTest {

    @Test
    void parsesMixedCommandArgs() {
        assertEquals(List.of(), CommandArgsParser.parse(""));
        assertEquals(List.of("jinan", "trench", true, 30, 1.5, "123"),
                CommandArgsParser.parse("jinan,trench,true,30,1.5,\"123\""));
    }

    @Test
    void savesAndLoadsSessionContext(@TempDir Path tempDir) {
        Path ctxFile = tempDir.resolve("ctx.json");
        SessionContextStore store = new SessionContextStore(ctxFile.toString());
        assertNull(store.load().gameId());

        store.save("abc-123", "http://127.0.0.1:18084");
        SessionContextStore.SessionContext loaded = store.load();
        assertEquals("abc-123", loaded.gameId());
        assertEquals("http://127.0.0.1:18084", loaded.server());
    }
}
