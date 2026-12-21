package com.highontek.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.highontek.model.entity.InventoryItem;
import com.highontek.model.entity.User;
import com.highontek.model.entity.WishlistBundle;
import com.highontek.model.entity.WishlistItem;
import com.highontek.repository.InventoryItemRepository;
import com.highontek.repository.UserRepository;
import com.highontek.repository.WishlistBundleRepository;
import com.highontek.repository.WishlistItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/wishlist")
@RequiredArgsConstructor
public class WishlistController {

    private final WishlistItemRepository wishlistRepository;
    private final WishlistBundleRepository bundleRepository;
    private final UserRepository userRepository;
    private final InventoryItemRepository itemRepository;
    private final ObjectMapper objectMapper;

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<List<String>> getUserWishlistIds(@RequestParam String userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        List<String> itemIds = wishlistRepository.findByUserOrderByCreatedAtDesc(user)
                .stream()
                .map(w -> w.getItem().getId())
                .collect(Collectors.toList());

        return ResponseEntity.ok(itemIds);
    }

    /**
     * Returns full InventoryItem records for a list of IDs regardless of status
     * (so locked/staged/sold wishlist items still display their updated status accurately).
     */
    @PostMapping("/items/lookup")
    @Transactional(readOnly = true)
    public ResponseEntity<List<InventoryItem>> lookupWishlistItems(@RequestBody Map<String, List<String>> body) {
        List<String> ids = body.get("itemIds");
        if (ids == null || ids.isEmpty()) {
            return ResponseEntity.ok(Collections.emptyList());
        }
        return ResponseEntity.ok(itemRepository.findAllById(ids));
    }

    @PostMapping("/toggle")
    @Transactional
    public ResponseEntity<Map<String, Object>> toggleWishlist(@RequestBody Map<String, String> body) {
        String userId = body.get("userId");
        String itemId = body.get("itemId");

        if (userId == null || itemId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "userId and itemId are required");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        InventoryItem item = itemRepository.findById(itemId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Item not found"));

        boolean exists = wishlistRepository.existsByUserAndItem(user, item);
        if (exists) {
            wishlistRepository.deleteByUserAndItem(user, item);
            return ResponseEntity.ok(Map.of(
                    "action", "REMOVED",
                    "itemId", itemId,
                    "isWishlisted", false
            ));
        } else {
            WishlistItem w = WishlistItem.builder()
                    .user(user)
                    .item(item)
                    .build();
            wishlistRepository.save(w);
            return ResponseEntity.ok(Map.of(
                    "action", "ADDED",
                    "itemId", itemId,
                    "isWishlisted", true
            ));
        }
    }

    // =========================================================
    // Bundle Folders CRUD
    // =========================================================

    @GetMapping("/bundles")
    @Transactional(readOnly = true)
    public ResponseEntity<List<Map<String, Object>>> getUserBundles(@RequestParam String userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        List<Map<String, Object>> result = bundleRepository.findByUserOrderByCreatedAtDesc(user)
                .stream()
                .map(this::formatBundle)
                .collect(Collectors.toList());

        return ResponseEntity.ok(result);
    }

    @PostMapping("/bundles")
    @Transactional
    public ResponseEntity<Map<String, Object>> createBundle(@RequestBody Map<String, Object> body) {
        String userId = (String) body.get("userId");
        String name = (String) body.get("name");
        if (userId == null || name == null || name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "userId and bundle name are required");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        @SuppressWarnings("unchecked")
        List<String> itemIds = (List<String>) body.getOrDefault("itemIds", Collections.emptyList());
        Integer customOffer = body.get("customOffer") != null ? ((Number) body.get("customOffer")).intValue() : null;

        // Also ensure any items placed into a folder are added to the user's wishlist
        for (String itemId : itemIds) {
            itemRepository.findById(itemId).ifPresent(item -> {
                if (!wishlistRepository.existsByUserAndItem(user, item)) {
                    wishlistRepository.save(WishlistItem.builder().user(user).item(item).build());
                }
            });
        }

        WishlistBundle bundle = WishlistBundle.builder()
                .id("bnd_" + UUID.randomUUID().toString().substring(0, 8))
                .user(user)
                .name(name.trim())
                .itemIds(serializeIds(itemIds))
                .customOffer(customOffer)
                .build();

        WishlistBundle saved = bundleRepository.save(bundle);
        return ResponseEntity.status(HttpStatus.CREATED).body(formatBundle(saved));
    }

    @PutMapping("/bundles/{bundleId}")
    @Transactional
    public ResponseEntity<Map<String, Object>> updateBundle(
            @PathVariable String bundleId,
            @RequestBody Map<String, Object> body
    ) {
        WishlistBundle bundle = bundleRepository.findById(bundleId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Bundle folder not found"));

        if (body.containsKey("name") && body.get("name") != null && !((String) body.get("name")).isBlank()) {
            bundle.setName(((String) body.get("name")).trim());
        }
        if (body.containsKey("itemIds")) {
            @SuppressWarnings("unchecked")
            List<String> itemIds = (List<String>) body.get("itemIds");
            bundle.setItemIds(serializeIds(itemIds != null ? itemIds : Collections.emptyList()));
        }
        if (body.containsKey("customOffer")) {
            Object offerVal = body.get("customOffer");
            bundle.setCustomOffer(offerVal != null && !String.valueOf(offerVal).isBlank()
                    ? ((Number) offerVal).intValue()
                    : null);
        }

        WishlistBundle saved = bundleRepository.save(bundle);
        return ResponseEntity.ok(formatBundle(saved));
    }

    @DeleteMapping("/bundles/{bundleId}")
    @Transactional
    public ResponseEntity<Map<String, Object>> deleteBundle(@PathVariable String bundleId) {
        if (!bundleRepository.existsById(bundleId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Bundle folder not found");
        }
        bundleRepository.deleteById(bundleId);
        return ResponseEntity.ok(Map.of("deleted", true, "bundleId", bundleId));
    }

    private String serializeIds(List<String> ids) {
        try {
            return objectMapper.writeValueAsString(ids.stream().distinct().collect(Collectors.toList()));
        } catch (Exception e) {
            return "[]";
        }
    }

    private List<String> parseIds(String json) {
        if (json == null || json.isBlank()) return new ArrayList<>();
        try {
            return objectMapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (Exception e) {
            return new ArrayList<>();
        }
    }

    private Map<String, Object> formatBundle(WishlistBundle b) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", b.getId());
        map.put("name", b.getName());
        map.put("itemIds", parseIds(b.getItemIds()));
        map.put("customOffer", b.getCustomOffer());
        map.put("createdAt", b.getCreatedAt());
        map.put("updatedAt", b.getUpdatedAt());
        return map;
    }
}
