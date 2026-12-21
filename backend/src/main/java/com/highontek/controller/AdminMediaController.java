package com.highontek.controller;

import com.highontek.model.entity.MediaAsset;
import com.highontek.repository.MediaAssetRepository;
import com.highontek.service.MediaStorageService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.*;

@RestController
@RequestMapping("/api/admin/media")
@RequiredArgsConstructor
public class AdminMediaController {

    private final MediaAssetRepository mediaAssetRepository;
    private final MediaStorageService storageService;

    @PostMapping("/upload")
    @Transactional
    public ResponseEntity<Map<String, Object>> uploadMedia(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "thumb", required = false) MultipartFile thumb,
            @RequestParam(value = "itemId", required = false) String itemId,
            @RequestParam(value = "width", required = false) Integer width,
            @RequestParam(value = "height", required = false) Integer height
    ) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image file is required");
        }

        String folder = (itemId != null && !itemId.isBlank())
                ? itemId.replaceAll("[^a-zA-Z0-9_-]", "_")
                : "staging";
        String id = "med_" + UUID.randomUUID().toString().substring(0, 12);
        String ext = guessExtension(file.getOriginalFilename(), file.getContentType());

        MediaStorageService.StoredFile storedFull = storageService.storeActive(folder, id + "_full" + ext, file);
        MediaStorageService.StoredFile storedThumb = null;
        long totalSize = storedFull.sizeBytes();

        if (thumb != null && !thumb.isEmpty()) {
            String thumbExt = guessExtension(thumb.getOriginalFilename(), thumb.getContentType());
            storedThumb = storageService.storeActive(folder, id + "_thumb" + thumbExt, thumb);
            totalSize += storedThumb.sizeBytes();
        }

        MediaAsset asset = MediaAsset.builder()
                .id(id)
                .itemId((itemId != null && !itemId.isBlank()) ? itemId : null)
                .originalName(file.getOriginalFilename())
                .url(storedFull.publicUrl())
                .thumbUrl(storedThumb != null ? storedThumb.publicUrl() : storedFull.publicUrl())
                .storageKey(storedFull.storageKey())
                .thumbStorageKey(storedThumb != null ? storedThumb.storageKey() : null)
                .mimeType(file.getContentType() != null ? file.getContentType() : "image/webp")
                .sizeBytes(totalSize)
                .width(width)
                .height(height)
                .status("ACTIVE")
                .build();

        MediaAsset saved = mediaAssetRepository.save(asset);
        return ResponseEntity.status(HttpStatus.CREATED).body(toDto(saved));
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<Map<String, Object>> moveToRecycleBin(@PathVariable String id) throws IOException {
        MediaAsset asset = mediaAssetRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Media asset not found"));

        return ResponseEntity.ok(trashAsset(asset));
    }

    @DeleteMapping("/by-url")
    @Transactional
    public ResponseEntity<Map<String, Object>> moveToRecycleBinByUrl(@RequestParam("url") String url) throws IOException {
        Optional<MediaAsset> opt = mediaAssetRepository.findFirstByUrl(url);
        if (opt.isEmpty()) {
            return ResponseEntity.ok(Map.of(
                    "moved_to_recycle_bin", false,
                    "reason", "External or unmanaged asset removed from reference"
            ));
        }
        return ResponseEntity.ok(trashAsset(opt.get()));
    }

    @GetMapping("/recycle-bin")
    public ResponseEntity<Map<String, Object>> getRecycleBin() {
        List<MediaAsset> trashed = mediaAssetRepository.findByStatusOrderByDeletedAtDesc("RECYCLE_BIN");
        List<MediaAsset> active = mediaAssetRepository.findByStatusOrderByDeletedAtDesc("ACTIVE");

        long trashBytes = trashed.stream().mapToLong(a -> a.getSizeBytes() != null ? a.getSizeBytes() : 0L).sum();
        long activeBytes = active.stream().mapToLong(a -> a.getSizeBytes() != null ? a.getSizeBytes() : 0L).sum();

        List<Map<String, Object>> items = new ArrayList<>();
        for (MediaAsset asset : trashed) {
            items.add(toDto(asset));
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("items", items);
        res.put("trash_count", trashed.size());
        res.put("trash_bytes", trashBytes);
        res.put("active_count", active.size());
        res.put("active_bytes", activeBytes);
        return ResponseEntity.ok(res);
    }

    @PostMapping("/{id}/restore")
    @Transactional
    public ResponseEntity<Map<String, Object>> restoreFromRecycleBin(@PathVariable String id) throws IOException {
        MediaAsset asset = mediaAssetRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Media asset not found"));

        if (!"RECYCLE_BIN".equals(asset.getStatus())) {
            return ResponseEntity.ok(Map.of("restored", true, "asset", toDto(asset)));
        }

        String restoredUrl = storageService.restoreFromRecycleBin(asset.getTrashKey(), asset.getStorageKey());
        String restoredThumbUrl = asset.getThumbUrl();
        if (asset.getThumbTrashKey() != null && asset.getThumbStorageKey() != null) {
            restoredThumbUrl = storageService.restoreFromRecycleBin(asset.getThumbTrashKey(), asset.getThumbStorageKey());
        }

        asset.setUrl(restoredUrl);
        asset.setThumbUrl(restoredThumbUrl);
        asset.setTrashKey(null);
        asset.setThumbTrashKey(null);
        asset.setStatus("ACTIVE");
        asset.setDeletedAt(null);
        MediaAsset saved = mediaAssetRepository.save(asset);

        return ResponseEntity.ok(Map.of("restored", true, "asset", toDto(saved)));
    }

    @DeleteMapping("/{id}/purge")
    @Transactional
    public ResponseEntity<Map<String, Object>> purgeSingle(@PathVariable String id) throws IOException {
        MediaAsset asset = mediaAssetRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Media asset not found"));

        long freed = purgeFiles(asset);
        mediaAssetRepository.delete(asset);

        return ResponseEntity.ok(Map.of("purged", true, "id", id, "freed_bytes", freed));
    }

    @DeleteMapping("/recycle-bin")
    @Transactional
    public ResponseEntity<Map<String, Object>> emptyRecycleBin() throws IOException {
        List<MediaAsset> trashed = mediaAssetRepository.findByStatusOrderByDeletedAtDesc("RECYCLE_BIN");
        long freedBytes = 0L;
        int purgedCount = 0;

        for (MediaAsset asset : trashed) {
            freedBytes += purgeFiles(asset);
            mediaAssetRepository.delete(asset);
            purgedCount++;
        }

        return ResponseEntity.ok(Map.of(
                "purged_count", purgedCount,
                "freed_bytes", freedBytes
        ));
    }

    private Map<String, Object> trashAsset(MediaAsset asset) throws IOException {
        if ("RECYCLE_BIN".equals(asset.getStatus())) {
            return Map.of("moved_to_recycle_bin", true, "asset", toDto(asset));
        }

        String trashKey = storageService.moveToRecycleBin(asset.getStorageKey());
        String thumbTrashKey = asset.getThumbStorageKey() != null
                ? storageService.moveToRecycleBin(asset.getThumbStorageKey())
                : null;

        asset.setTrashKey(trashKey);
        asset.setThumbTrashKey(thumbTrashKey);
        asset.setStatus("RECYCLE_BIN");
        asset.setDeletedAt(LocalDateTime.now());
        MediaAsset saved = mediaAssetRepository.save(asset);

        return Map.of("moved_to_recycle_bin", true, "asset", toDto(saved));
    }

    private long purgeFiles(MediaAsset asset) throws IOException {
        long bytes = asset.getSizeBytes() != null ? asset.getSizeBytes() : 0L;
        storageService.purgeFile(asset.getTrashKey());
        storageService.purgeFile(asset.getThumbTrashKey());
        storageService.purgeFile(asset.getStorageKey());
        storageService.purgeFile(asset.getThumbStorageKey());
        return bytes;
    }

    private Map<String, Object> toDto(MediaAsset asset) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", asset.getId());
        dto.put("item_id", asset.getItemId());
        dto.put("original_name", asset.getOriginalName());
        dto.put("url", asset.getUrl());
        dto.put("thumb_url", asset.getThumbUrl());
        dto.put("preview_url", "RECYCLE_BIN".equals(asset.getStatus())
                ? storageService.publicUrlForTrashKey(asset.getThumbTrashKey() != null ? asset.getThumbTrashKey() : asset.getTrashKey())
                : (asset.getThumbUrl() != null ? asset.getThumbUrl() : asset.getUrl()));
        dto.put("mime_type", asset.getMimeType());
        dto.put("size_bytes", asset.getSizeBytes());
        dto.put("width", asset.getWidth());
        dto.put("height", asset.getHeight());
        dto.put("status", asset.getStatus());
        dto.put("created_at", asset.getCreatedAt());
        dto.put("deleted_at", asset.getDeletedAt());
        return dto;
    }

    private String guessExtension(String filename, String contentType) {
        if (filename != null && filename.contains(".")) {
            String ext = filename.substring(filename.lastIndexOf('.')).toLowerCase();
            if (ext.matches("\\.(webp|jpg|jpeg|png|gif)")) {
                return ext;
            }
        }
        if (contentType != null && contentType.contains("webp")) return ".webp";
        if (contentType != null && contentType.contains("png")) return ".png";
        return ".webp";
    }
}
