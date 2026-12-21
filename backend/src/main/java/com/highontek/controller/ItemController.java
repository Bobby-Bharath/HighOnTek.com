package com.highontek.controller;

import com.highontek.model.entity.InventoryItem;
import com.highontek.model.enums.ItemStatus;
import com.highontek.repository.ChatSessionRepository;
import com.highontek.repository.InventoryItemRepository;
import com.highontek.service.MediaStorageService;
import com.highontek.service.PlatformConfigService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ItemController {

    private final InventoryItemRepository itemRepository;
    private final ChatSessionRepository sessionRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final PlatformConfigService platformConfigService;
    private final MediaStorageService mediaStorageService;

    @GetMapping("/booking-options")
    public ResponseEntity<Map<String, Object>> getBookingOptions() {
        return ResponseEntity.ok(platformConfigService.getPublicBookingOptions());
    }

    @PostMapping("/media/payment-proof")
    public ResponseEntity<Map<String, Object>> uploadPaymentProof(@RequestParam("file") MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Payment proof image file is required");
        }
        String original = file.getOriginalFilename() != null ? file.getOriginalFilename().toLowerCase() : "";
        String ext = original.endsWith(".png") ? ".png" : original.endsWith(".webp") ? ".webp" : ".jpg";
        String filename = "proof_" + UUID.randomUUID().toString().substring(0, 12) + ext;
        MediaStorageService.StoredFile stored = mediaStorageService.storeActive("payment_proofs", filename, file);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "url", stored.publicUrl(),
                "storage_key", stored.storageKey(),
                "size_bytes", stored.sizeBytes()
        ));
    }

    @GetMapping("/items")
    public ResponseEntity<List<InventoryItem>> getItems(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search
    ) {
        String catFilter = (category != null && !category.isBlank() && !category.equalsIgnoreCase("All"))
                ? category.trim().toUpperCase()
                : null;

        ItemStatus statusEnum = null;
        if (status != null && !status.equalsIgnoreCase("All")) {
            try {
                statusEnum = ItemStatus.valueOf(status.toUpperCase());
            } catch (IllegalArgumentException ignored) {}
        }

        List<InventoryItem> items;
        if (catFilter == null && statusEnum == null && (search == null || search.isBlank())) {
            // Showroom default: AVAILABLE, IN_NEGOTIATION, SOLD
            items = itemRepository.findByStatusInOrderByCreatedAtDesc(
                    List.of(ItemStatus.AVAILABLE, ItemStatus.IN_NEGOTIATION, ItemStatus.SOLD)
            );
        } else {
            items = itemRepository.searchInventory(catFilter, statusEnum, (search != null && !search.isBlank()) ? search.trim() : null);
        }

        return ResponseEntity.ok(items);
    }

    @GetMapping("/items/{id}")
    public ResponseEntity<InventoryItem> getItemById(@PathVariable String id) {
        return itemRepository.findById(id)
                .or(() -> itemRepository.findBySku(id))
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> getStats() {
        Map<String, Object> stats = new HashMap<>();
        long totalItems = itemRepository.count();
        long available = itemRepository.findByStatus(ItemStatus.AVAILABLE).size();
        long inNeg = itemRepository.findByStatus(ItemStatus.IN_NEGOTIATION).size();
        long staged = itemRepository.findByStatusInOrderByCreatedAtDesc(List.of(ItemStatus.DRAFT, ItemStatus.STAGED)).size();
        long sold = itemRepository.findByStatus(ItemStatus.SOLD).size();
        long activeSessions = sessionRepository.count();

        stats.put("total_items", totalItems);
        stats.put("available_items", available);
        stats.put("in_negotiation", inNeg);
        stats.put("staged_items", staged);
        stats.put("sold_items", sold);
        stats.put("active_sessions", activeSessions);
        stats.put("total_revenue", sold * 35000); // Estimated or aggregated

        return ResponseEntity.ok(stats);
    }

    @PostMapping("/items")
    public ResponseEntity<InventoryItem> createItem(@RequestBody InventoryItem item) {
        if (item.getId() == null) {
            String catPrefix = (item.getCategory() != null && !item.getCategory().isBlank()) ? item.getCategory().toLowerCase() : "hw";
            item.setId("itm_" + catPrefix + "_" + java.util.UUID.randomUUID().toString().substring(0, 8));
        }
        if (item.getStatus() == null) {
            item.setStatus(ItemStatus.AVAILABLE);
        }
        InventoryItem saved = itemRepository.save(item);
        return ResponseEntity.status(org.springframework.http.HttpStatus.CREATED).body(saved);
    }

    @PutMapping("/items/{id}")
    public ResponseEntity<InventoryItem> updateItem(@PathVariable String id, @RequestBody InventoryItem update) {
        return itemRepository.findById(id)
                .map(existing -> {
                    if (update.getTitle() != null) existing.setTitle(update.getTitle());
                    if (update.getAskingPrice() != null) existing.setAskingPrice(update.getAskingPrice());
                    if (update.getMinPrice() != null) existing.setMinPrice(update.getMinPrice());
                    if (update.getStatus() != null) existing.setStatus(update.getStatus());
                    if (update.getWearNotes() != null) existing.setWearNotes(update.getWearNotes());
                    if (update.getDescription() != null) existing.setDescription(update.getDescription());
                    if (update.getBenchmarkImages() != null) existing.setBenchmarkImages(update.getBenchmarkImages());
                    if (update.getStressTestBadge() != null) existing.setStressTestBadge(update.getStressTestBadge());
                    InventoryItem saved = itemRepository.save(existing);
                    messagingTemplate.convertAndSend("/topic/marketplace.itemUpdated", saved);
                    return ResponseEntity.ok(saved);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/items/{id}")
    public ResponseEntity<Void> deleteItem(@PathVariable String id) {
        if (itemRepository.existsById(id)) {
            itemRepository.deleteById(id);
            return ResponseEntity.noContent().build();
        }
        return ResponseEntity.notFound().build();
    }
}
