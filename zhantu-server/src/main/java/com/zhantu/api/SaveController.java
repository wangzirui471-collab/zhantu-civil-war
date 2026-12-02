package com.zhantu.api;

import com.zhantu.api.dto.ImportSaveRequest;
import com.zhantu.api.dto.SaveSlotRequest;
import com.zhantu.api.vo.LoadSaveResponse;
import com.zhantu.api.vo.SaveSlotVo;
import com.zhantu.common.Result;
import com.zhantu.service.GameService;
import com.zhantu.service.SaveService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * 存档导出 / 导入 / 快照 / 命名存档槽管理。
 *
 * 导出的 JSON 必须与浏览器版完全一致
 * （{@code {format:'civil-war-map', version:1, state, timeline}}），
 * 因此导出端点【不包装 Result】，直接回传原始字符串。
 */
@Tag(name = "存档", description = "导出、导入、快照与持久化存档槽管理")
@RestController
@RequestMapping("/api/v1/games")
public class SaveController {

    private final GameService gameService;
    private final SaveService saveService;

    public SaveController(GameService gameService, SaveService saveService) {
        this.gameService = gameService;
        this.saveService = saveService;
    }

    @Operation(summary = "导出存档", description = "返回与网页版完全一致的原生存档 JSON")
    @GetMapping("/{id}/export")
    public ResponseEntity<byte[]> export(@PathVariable String id) {
        String raw = gameService.export(id);
        String safeId = id == null ? "unknown" : id.replaceAll("[^A-Za-z0-9_-]", "_");
        String filename = "zhantu-" + LocalDate.now() + "-" + safeId + ".json";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(MediaType.APPLICATION_JSON)
                .body(raw.getBytes(StandardCharsets.UTF_8));
    }

    @Operation(summary = "导入存档", description = "接受网页版导出的 JSON，开出一局新会话")
    @PostMapping("/import")
    public Result<Map<String, Object>> importSave(@Valid @RequestBody ImportSaveRequest request) {
        return Result.ok(gameService.importSave(request.era(), request.raw()));
    }

    @Operation(summary = "写入快照", description = "把当前战局落盘，返回字节数")
    @PostMapping("/{id}/snapshot")
    public Result<Map<String, Object>> snapshot(@PathVariable String id) {
        return Result.ok(gameService.snapshot(id));
    }

    @Operation(summary = "列出存档清单", description = "从数据库列出该战局的全部命名存档槽（进程重启后仍可用）")
    @GetMapping("/{id}/saves")
    public Result<List<SaveSlotVo>> listSaves(@PathVariable String id) {
        return Result.ok(saveService.listSlots(id));
    }

    @Operation(summary = "写入命名存档", description = "快照原子写盘并将元数据落库；同名槽位覆盖更新")
    @PostMapping("/{id}/saves")
    public Result<SaveSlotVo> createSave(@PathVariable String id,
                                         @Valid @RequestBody SaveSlotRequest request) {
        return Result.ok(saveService.saveSlot(id, request.slotName()));
    }

    @Operation(summary = "载入命名存档", description = "从磁盘读取快照并按原会话 ID 恢复到引擎内存")
    @PostMapping("/{id}/saves/{slot}/load")
    public Result<LoadSaveResponse> loadSave(@PathVariable String id,
                                             @PathVariable String slot) {
        return Result.ok(saveService.loadSlot(id, slot));
    }

    @Operation(summary = "删除命名存档", description = "删除数据库索引行与对应磁盘快照文件")
    @DeleteMapping("/{id}/saves/{slot}")
    public Result<Map<String, Object>> deleteSave(@PathVariable String id,
                                                  @PathVariable String slot) {
        return Result.ok(saveService.deleteSlot(id, slot));
    }
}
