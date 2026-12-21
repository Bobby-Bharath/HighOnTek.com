package com.highontek.controller;

import com.highontek.dto.auth.UserDTO;
import com.highontek.model.entity.ChatSession;
import com.highontek.model.entity.InventoryItem;
import com.highontek.model.entity.Message;
import com.highontek.model.entity.User;
import com.highontek.model.enums.ConditionGrade;
import com.highontek.model.enums.ItemStatus;
import com.highontek.model.enums.MessageType;
import com.highontek.model.enums.SessionStatus;
import com.highontek.model.enums.UserRole;
import com.highontek.model.enums.UserStatus;
import com.highontek.repository.ChatSessionRepository;
import com.highontek.repository.InventoryItemRepository;
import com.highontek.repository.PlatformSettingRepository;
import com.highontek.repository.UserRepository;
import com.highontek.repository.WishlistItemRepository;
import com.highontek.service.NotificationService;
import com.highontek.service.PlatformConfigService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

    private final InventoryItemRepository itemRepository;
    private final ChatSessionRepository sessionRepository;
    private final UserRepository userRepository;
    private final WishlistItemRepository wishlistRepository;
    private final PlatformSettingRepository settingRepository;
    private final PlatformConfigService platformConfigService;
    private final NotificationService notificationService;
    private final SimpMessagingTemplate messagingTemplate;
    private final com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    // 1. The Workbench (Inventory Staging)
    @GetMapping("/staging")
    public ResponseEntity<List<InventoryItem>> getStagingItems() {
        List<InventoryItem> items = itemRepository.findByStatusInOrderByCreatedAtDesc(
                List.of(ItemStatus.DRAFT, ItemStatus.STAGED)
        );
        return ResponseEntity.ok(items);
    }

    @PostMapping("/staging")
    public ResponseEntity<InventoryItem> createStagedItem(@RequestBody InventoryItem item) {
        if (item.getId() == null) item.setId("itm_stg_" + UUID.randomUUID().toString().substring(0, 8));
        if (item.getStatus() == null) item.setStatus(ItemStatus.STAGED);
        InventoryItem saved = itemRepository.save(item);
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PostMapping("/staging/{id}/publish")
    public ResponseEntity<InventoryItem> publishToLiveSales(@PathVariable String id) {
        InventoryItem item = itemRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Item not found"));
        item.setStatus(ItemStatus.AVAILABLE);
        InventoryItem saved = itemRepository.save(item);
        messagingTemplate.convertAndSend("/topic/marketplace.itemUpdated", saved);
        return ResponseEntity.ok(saved);
    }

    @PostMapping("/items/{id}/unpublish")
    public ResponseEntity<InventoryItem> unpublishToStaging(@PathVariable String id) {
        InventoryItem item = itemRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Item not found"));
        item.setStatus(ItemStatus.STAGED);
        InventoryItem saved = itemRepository.save(item);
        messagingTemplate.convertAndSend("/topic/marketplace.itemStatusChanged", Map.of(
                "itemId", saved.getId(),
                "status", saved.getStatus().name()
        ));
        return ResponseEntity.ok(saved);
    }

    @PostMapping("/items/{id}/toggle-pending")
    public ResponseEntity<InventoryItem> toggleSalePending(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        InventoryItem item = itemRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Item not found"));
        boolean isPending = Boolean.TRUE.equals(body.get("isPending"));
        item.setStatus(isPending ? ItemStatus.SALE_PENDING : ItemStatus.AVAILABLE);
        InventoryItem saved = itemRepository.save(item);
        messagingTemplate.convertAndSend("/topic/marketplace.itemUpdated", saved);
        return ResponseEntity.ok(saved);
    }

    @PatchMapping("/items/{id}/price")
    public ResponseEntity<InventoryItem> quickEditPrice(
            @PathVariable String id,
            @RequestBody Map<String, Object> body
    ) {
        InventoryItem item = itemRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Item not found"));

        if (body.containsKey("askingPrice")) {
            item.setAskingPrice(((Number) body.get("askingPrice")).intValue());
        }
        if (body.containsKey("minPrice") && body.get("minPrice") != null) {
            item.setMinPrice(((Number) body.get("minPrice")).intValue());
        }

        InventoryItem saved = itemRepository.save(item);
        messagingTemplate.convertAndSend("/topic/marketplace.itemUpdated", saved);
        return ResponseEntity.ok(saved);
    }

    // 2. The Showroom (Live Sales)
    @GetMapping("/live-sales")
    public ResponseEntity<List<InventoryItem>> getLiveSales() {
        List<InventoryItem> items = itemRepository.findByStatusInOrderByCreatedAtDesc(
                List.of(ItemStatus.AVAILABLE, ItemStatus.IN_NEGOTIATION, ItemStatus.SALE_PENDING)
        );
        return ResponseEntity.ok(items);
    }

    // 3. The Ledger (Completed Orders)
    @GetMapping("/orders")
    @Transactional(readOnly = true)
    public ResponseEntity<List<Map<String, Object>>> getCompletedOrders() {
        List<ChatSession> soldSessions = sessionRepository.findByStatus(SessionStatus.SOLD);
        List<Map<String, Object>> result = new ArrayList<>();

        for (ChatSession cs : soldSessions) {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("session_id", cs.getId());
            map.put("item_id", cs.getItem().getId());
            map.put("item_title", cs.getItem().getTitle());
            map.put("item_sku", cs.getItem().getSku());
            map.put("item_thumbnail", cs.getItem().getThumbnail());
            map.put("serial_number", cs.getItem().getSerialNumber());
            map.put("buyer_id", cs.getBuyer().getId());
            map.put("buyer_name", cs.getBuyer().getName());
            map.put("buyer_email", cs.getBuyer().getEmail());
            map.put("buyer_avatar", cs.getBuyer().getAvatar());
            int agreed = cs.getAgreedPrice() != null ? cs.getAgreedPrice() : cs.getAskingPrice();
            int ship = cs.getShippingFee() != null ? cs.getShippingFee() : 0;
            int ins = cs.getInsuranceFee() != null ? cs.getInsuranceFee() : 0;
            int hand = cs.getHandlingFee() != null ? cs.getHandlingFee() : 0;
            int total = cs.getTotalAmount() != null ? cs.getTotalAmount() : (agreed + ship + ins + hand);
            map.put("agreed_price", agreed);
            map.put("shipping_fee", ship);
            map.put("insurance_fee", ins);
            map.put("handling_fee", hand);
            map.put("total_amount", total);
            map.put("payment_method", cs.getPaymentMethod());
            map.put("payment_utr", cs.getPaymentUtr());
            map.put("payment_screenshot", cs.getPaymentScreenshot());
            map.put("fulfillment_type", cs.getFulfillmentType() != null ? cs.getFulfillmentType() : "SELF_PICKUP");
            map.put("pickup_status", cs.getPickupStatus() != null ? cs.getPickupStatus() : "NOT_APPLICABLE");
            map.put("delivery_notes", cs.getDeliveryNotes());
            map.put("shipping_address", cs.getShippingAddress());
            map.put("tracking_number", "SELF_PICKUP".equalsIgnoreCase(cs.getFulfillmentType()) ? null : cs.getTrackingNumber());
            map.put("carrier", cs.getCarrier());
            map.put("completed_at", cs.getUpdatedAt());
            result.add(map);
        }

        return ResponseEntity.ok(result);
    }

    @PatchMapping("/orders/{sessionId}/tracking")
    @Transactional
    public ResponseEntity<Map<String, Object>> updateTracking(
            @PathVariable String sessionId,
            @RequestBody Map<String, String> body
    ) {
        ChatSession cs = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));
        String fType = cs.getFulfillmentType() != null ? cs.getFulfillmentType() : "SELF_PICKUP";
        if ("SELF_PICKUP".equalsIgnoreCase(fType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Self-Pickup orders do not use courier tracking IDs.");
        }
        String awb = body.get("trackingNumber");
        if (awb == null || awb.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tracking ID is required.");
        }
        cs.setTrackingNumber(awb.trim());
        if (body.containsKey("carrier") && body.get("carrier") != null && !body.get("carrier").isBlank()) {
            cs.setCarrier(body.get("carrier").trim());
        }
        cs.setPickupStatus("DISPATCHED");
        cs.setUpdatedAt(LocalDateTime.now());

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(cs)
                .senderId("usr_admin_01")
                .senderRole(UserRole.ADMIN)
                .senderName("HighOnTek Logistics Desk")
                .type(MessageType.FULFILLMENT_UPDATED)
                .content("Tracking Updated: Dispatch arranged via " + (cs.getCarrier() != null ? cs.getCarrier() : "Express Courier") + " • AWB #" + awb.trim())
                .metadata(String.format("{\"tracking_number\":\"%s\",\"pickup_status\":\"DISPATCHED\"}", awb.trim()))
                .createdAt(LocalDateTime.now())
                .build();
        cs.addMessage(msg);
        sessionRepository.save(cs);

        try {
            notificationService.sendTrackingNotification(cs, cs.getBuyer(), awb.trim());
        } catch (Exception ignored) {}

        messagingTemplate.convertAndSend("/topic/session." + sessionId, Map.of(
                "id", msg.getId(), "type", msg.getType().name(), "content", msg.getContent(),
                "sender_role", "ADMIN", "sender_name", msg.getSenderName(), "created_at", msg.getCreatedAt()
        ));
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", sessionId));
        return ResponseEntity.ok(Map.of(
                "session_id", cs.getId(),
                "tracking_number", cs.getTrackingNumber(),
                "carrier", cs.getCarrier() != null ? cs.getCarrier() : "",
                "pickup_status", cs.getPickupStatus()
        ));
    }

    @PatchMapping("/orders/{sessionId}/pickup-status")
    @Transactional
    public ResponseEntity<Map<String, Object>> updatePickupStatus(
            @PathVariable String sessionId,
            @RequestBody Map<String, String> body
    ) {
        ChatSession cs = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found"));
        String status = body.getOrDefault("pickupStatus", "PICKED_UP_FROM_HIGHONTEK").trim().toUpperCase();
        cs.setPickupStatus(status);
        cs.setUpdatedAt(LocalDateTime.now());

        String text = switch (status) {
            case "PICKED_UP_FROM_HIGHONTEK" -> "PICKUP COMPLETED: Order handed over / picked up from HighOnTek Verification Lab.";
            case "READY_FOR_PICKUP" -> "READY FOR PICKUP: Hardware packed & ready for collection at HighOnTek Verification Lab.";
            default -> "Logistics status updated: " + status;
        };

        Message msg = Message.builder()
                .id("msg_" + UUID.randomUUID())
                .session(cs)
                .senderId("usr_admin_01")
                .senderRole(UserRole.ADMIN)
                .senderName("HighOnTek Dispatch Desk")
                .type(MessageType.FULFILLMENT_UPDATED)
                .content(text)
                .metadata(String.format("{\"pickup_status\":\"%s\"}", status))
                .createdAt(LocalDateTime.now())
                .build();
        cs.addMessage(msg);
        sessionRepository.save(cs);

        messagingTemplate.convertAndSend("/topic/session." + sessionId, Map.of(
                "id", msg.getId(), "type", msg.getType().name(), "content", msg.getContent(),
                "sender_role", "ADMIN", "sender_name", msg.getSenderName(), "created_at", msg.getCreatedAt()
        ));
        messagingTemplate.convertAndSend("/topic/sessions_list_updated", Map.of("sessionId", sessionId));

        return ResponseEntity.ok(Map.of(
                "session_id", cs.getId(),
                "pickup_status", cs.getPickupStatus()
        ));
    }

    // 4. The Negotiation Hub (Conversational CRM)
    @GetMapping("/negotiations")
    public ResponseEntity<List<Map<String, Object>>> getCRMGroupedNegotiations() {
        List<User> buyers = userRepository.findByRole(com.highontek.model.enums.UserRole.BUYER);
        List<Map<String, Object>> result = new ArrayList<>();

        for (User b : buyers) {
            List<ChatSession> buyerSessions = sessionRepository.findByBuyerOrderByUpdatedAtDesc(b);
            Map<String, Object> buyerData = new HashMap<>();

            Map<String, Object> buyerMap = new HashMap<>();
            buyerMap.put("id", b.getId());
            buyerMap.put("name", b.getName());
            buyerMap.put("email", b.getEmail());
            buyerMap.put("avatar", b.getAvatar());
            buyerMap.put("city", b.getCity());
            buyerData.put("buyer", buyerMap);

            buyerData.put("totalUnread", 0);
            buyerData.put("hasOfferPending", buyerSessions.stream().anyMatch(s -> s.getStatus() == SessionStatus.OFFER_MADE));
            buyerData.put("hasPaymentPending", buyerSessions.stream().anyMatch(s -> s.getStatus() == SessionStatus.PAYMENT_PENDING));

            List<Map<String, Object>> sessList = new ArrayList<>();
            for (ChatSession s : buyerSessions) {
                Map<String, Object> sm = new HashMap<>();
                sm.put("id", s.getId());
                sm.put("status", s.getStatus().name());
                sm.put("offer_status", s.getOfferStatus());
                sm.put("asking_price", s.getAskingPrice());
                sm.put("agreed_price", s.getAgreedPrice());
                sm.put("last_offer_amount", s.getLastOfferAmount());
                sm.put("fulfillment_type", s.getFulfillmentType() != null ? s.getFulfillmentType() : "SELF_PICKUP");
                sm.put("pickup_status", s.getPickupStatus() != null ? s.getPickupStatus() : "NOT_APPLICABLE");
                sm.put("payment_method", s.getPaymentMethod() != null ? s.getPaymentMethod() : "UPI_QR");
                sm.put("payment_utr", s.getPaymentUtr());
                sm.put("payment_screenshot", s.getPaymentScreenshot());
                sm.put("shipping_address", s.getShippingAddress());
                sm.put("tracking_number", "SELF_PICKUP".equalsIgnoreCase(s.getFulfillmentType()) ? null : s.getTrackingNumber());
                sm.put("shipping_fee", s.getShippingFee());
                sm.put("delivery_requested", s.getDeliveryRequested());
                boolean hasBundle = s.getBundleItems() != null && !s.getBundleItems().isBlank() && !"[]".equals(s.getBundleItems().trim());
                sm.put("is_bundle", hasBundle);
                sm.put("origin_type", hasBundle ? "WISHLIST_BUNDLE" : (s.getId() != null && s.getId().startsWith("cs_bundle_") ? "BUNDLE_FOLDER" : "SINGLE_SKU"));
                sm.put("created_at", s.getCreatedAt());
                sm.put("updated_at", s.getUpdatedAt());

                List<Map<String, Object>> itemsList = new ArrayList<>();

                if (s.getItem() != null) {
                    sm.put("item_id", s.getItem().getId());
                    sm.put("item_sku", s.getItem().getSku());
                    sm.put("item_title", s.getItem().getTitle());
                    sm.put("item_brand", s.getItem().getBrand());
                    sm.put("item_category", s.getItem().getCategory());
                    sm.put("item_thumbnail", s.getItem().getThumbnail());
                    sm.put("item_asking_price", s.getItem().getAskingPrice());
                    sm.put("item_status", s.getItem().getStatus().name());
                    sm.put("item_buyer_id", s.getItem().getBuyer() != null ? s.getItem().getBuyer().getId() : null);

                    Map<String, Object> leadItemMap = new HashMap<>();
                    leadItemMap.put("id", s.getItem().getId());
                    leadItemMap.put("sku", s.getItem().getSku());
                    leadItemMap.put("title", s.getItem().getTitle());
                    leadItemMap.put("category", s.getItem().getCategory());
                    leadItemMap.put("thumbnail", s.getItem().getThumbnail());
                    leadItemMap.put("asking_price", s.getItem().getAskingPrice());
                    leadItemMap.put("status", s.getItem().getStatus().name());
                    leadItemMap.put("is_lead", true);
                    itemsList.add(leadItemMap);
                }

                if (s.getBundleItems() != null && !s.getBundleItems().isBlank()) {
                    try {
                        List<Map<String, Object>> parsed = objectMapper.readValue(
                                s.getBundleItems(),
                                new com.fasterxml.jackson.core.type.TypeReference<List<Map<String, Object>>>() {}
                        );
                        for (Map<String, Object> p : parsed) {
                            String pId = (String) p.get("id");
                            if (pId != null && (s.getItem() == null || !pId.equals(s.getItem().getId()))) {
                                p.put("is_lead", false);
                                itemsList.add(p);
                            }
                        }
                    } catch (Exception ignored) {}
                }

                sm.put("items", itemsList);
                sessList.add(sm);
            }
            buyerData.put("sessions", sessList);
            result.add(buyerData);
        }

        return ResponseEntity.ok(result);
    }

    // 5. System Configuration (with persisted Gemini API & Platform Config)
    @GetMapping("/settings")
    public ResponseEntity<Map<String, Object>> getSettings() {
        return ResponseEntity.ok(platformConfigService.getFullSettings());
    }

    @PostMapping("/settings")
    @Transactional
    public ResponseEntity<Map<String, Object>> updateSettings(@RequestBody Map<String, Object> body) {
        platformConfigService.saveSettings(body);
        Map<String, Object> pubOptions = platformConfigService.getPublicBookingOptions();
        messagingTemplate.convertAndSend("/topic/booking_options_updated", pubOptions);
        return ResponseEntity.ok(platformConfigService.getFullSettings());
    }

    // ==========================================
    // 6. Inventory Batching & Bulk Operations
    // ==========================================

    @GetMapping("/batches")
    public ResponseEntity<List<String>> getBatches() {
        List<String> batches = itemRepository.findDistinctBatchGroups();
        return ResponseEntity.ok(batches);
    }

    @PostMapping("/items/bulk-status")
    @Transactional
    public ResponseEntity<Map<String, Object>> bulkUpdateStatus(@RequestBody Map<String, Object> body) {
        @SuppressWarnings("unchecked")
        List<String> itemIds = (List<String>) body.get("itemIds");
        String statusStr = (String) body.get("status");
        String batchGroup = (String) body.get("batchGroup");

        if (itemIds == null || itemIds.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "itemIds list is required.");
        }

        ItemStatus newStatus = null;
        if (statusStr != null && !statusStr.isBlank()) {
            try {
                newStatus = ItemStatus.valueOf(statusStr.toUpperCase());
            } catch (IllegalArgumentException e) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid item status: " + statusStr);
            }
        }

        int updatedCount = 0;
        for (String id : itemIds) {
            Optional<InventoryItem> opt = itemRepository.findById(id);
            if (opt.isPresent()) {
                InventoryItem item = opt.get();
                if (newStatus != null) {
                    item.setStatus(newStatus);
                    if (newStatus == ItemStatus.LOCKED || newStatus == ItemStatus.SOLD) {
                        List<User> interested = wishlistRepository.findUsersByItemId(item.getId());
                        notificationService.sendWishlistStockAlert(item, interested, newStatus.name());
                    }
                }
                if (batchGroup != null) {
                    item.setBatchGroup(batchGroup.trim());
                }
                InventoryItem savedItem = itemRepository.save(item);
                messagingTemplate.convertAndSend("/topic/marketplace.itemUpdated", savedItem);
                updatedCount++;
            }
        }

        return ResponseEntity.ok(Map.of(
                "message", "Successfully updated " + updatedCount + " inventory items.",
                "updatedCount", updatedCount
        ));
    }

    @PostMapping("/items/bulk-intake")
    @Transactional
    public ResponseEntity<Map<String, Object>> bulkIntakeItems(@RequestBody Map<String, Object> body) {
        String batchGroup = (String) body.getOrDefault("batchGroup", "Drop " + java.time.LocalDate.now());
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> rawItems = (List<Map<String, Object>>) body.get("items");

        if (rawItems == null || rawItems.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No items provided for bulk intake.");
        }

        List<InventoryItem> savedItems = new ArrayList<>();
        for (Map<String, Object> map : rawItems) {
            String id = (String) map.getOrDefault("id", "itm_bulk_" + UUID.randomUUID().toString().substring(0, 8));
            String sku = (String) map.getOrDefault("sku", "HOT-" + (1000 + new Random().nextInt(9000)) + "-BULK");
            String title = (String) map.getOrDefault("title", "Hardware Item");
            String brand = (String) map.getOrDefault("brand", "HighOnTek Verified");
            
            String cat = map.containsKey("category") && map.get("category") != null
                    ? String.valueOf(map.get("category")).trim().toUpperCase().replaceAll("[^A-Z0-9]+", "_")
                    : "GPU";
            if (cat.isBlank()) cat = "GPU";

            com.highontek.model.enums.ConditionGrade grade = com.highontek.model.enums.ConditionGrade.NEAR_MINT;
            if (map.containsKey("conditionGrade")) {
                try {
                    grade = com.highontek.model.enums.ConditionGrade.valueOf(((String) map.get("conditionGrade")).toUpperCase());
                } catch (Exception ignored) {}
            }

            int askingPrice = map.containsKey("askingPrice") ? ((Number) map.get("askingPrice")).intValue() : 25000;
            int originalMsrp = map.containsKey("originalMsrp") ? ((Number) map.get("originalMsrp")).intValue() : askingPrice + 5000;

            InventoryItem item = InventoryItem.builder()
                    .id(id)
                    .sku(sku)
                    .title(title)
                    .brand(brand)
                    .category(cat)
                    .conditionGrade(grade)
                    .conditionLabel((String) map.getOrDefault("conditionLabel", "Pristine A+"))
                    .askingPrice(askingPrice)
                    .minPrice(map.containsKey("minPrice") ? ((Number) map.get("minPrice")).intValue() : askingPrice - 2000)
                    .originalMsrp(originalMsrp)
                    // Freshly uploaded items MUST default to STAGED (Draft/Unavailable) so they are hidden from users
                    .status(ItemStatus.STAGED)
                    .batchGroup(batchGroup)
                    .thumbnail((String) map.getOrDefault("thumbnail", "https://images.unsplash.com/photo-1587202372775-e229f172b9d7?auto=format&fit=crop&w=600&q=80"))
                    .images((String) map.getOrDefault("images", "[\"https://images.unsplash.com/photo-1587202372775-e229f172b9d7?auto=format&fit=crop&w=600&q=80\"]"))
                    .wearNotes((String) map.getOrDefault("wearNotes", "Factory sealed / Bench verified."))
                    .specs((String) map.getOrDefault("specs", "{\"VRAM\":\"16GB GDDR6X\",\"TDP\":\"285W\"}"))
                    .inspectionReport((String) map.getOrDefault("inspectionReport", "{\"diagnostic\":\"Stress test passed 60m FurMark\"}"))
                    .serialNumber((String) map.getOrDefault("serialNumber", "SN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase()))
                    .stressTestBadge((String) map.getOrDefault("stressTestBadge", "Burn-in Certified: 60m FurMark @ 68°C"))
                    .build();

            savedItems.add(itemRepository.save(item));
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "message", "Successfully ingested " + savedItems.size() + " items into staged inventory.",
                "batchGroup", batchGroup,
                "count", savedItems.size(),
                "items", savedItems
        ));
    }

    @PostMapping("/items/{id}/lock")
    @Transactional
    public ResponseEntity<InventoryItem> lockItem(@PathVariable String id) {
        InventoryItem item = itemRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Item not found"));
        item.setStatus(ItemStatus.LOCKED);
        InventoryItem saved = itemRepository.save(item);

        // Notify wishlist subscribers
        List<User> interested = wishlistRepository.findUsersByItemId(id);
        notificationService.sendWishlistStockAlert(saved, interested, "LOCKED");
        messagingTemplate.convertAndSend("/topic/marketplace.itemUpdated", saved);

        return ResponseEntity.ok(saved);
    }

    @PostMapping("/items/{id}/unlock")
    @Transactional
    public ResponseEntity<InventoryItem> unlockItem(@PathVariable String id) {
        InventoryItem item = itemRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Item not found"));
        item.setStatus(ItemStatus.AVAILABLE);
        InventoryItem saved = itemRepository.save(item);
        messagingTemplate.convertAndSend("/topic/marketplace.itemUpdated", saved);
        return ResponseEntity.ok(saved);
    }

    // ==========================================
    // 6B. Full Product Studio CRUD & Clone
    // ==========================================

    @GetMapping("/items/{id}")
    public ResponseEntity<InventoryItem> getAdminItem(@PathVariable String id) {
        InventoryItem item = itemRepository.findById(id)
                .or(() -> itemRepository.findBySku(id))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Item not found"));
        return ResponseEntity.ok(item);
    }

    @PostMapping("/items")
    @Transactional
    public ResponseEntity<InventoryItem> createFullItem(@RequestBody Map<String, Object> payload) {
        InventoryItem item = new InventoryItem();
        applyStudioPayload(item, payload, true);
        InventoryItem saved = itemRepository.save(item);
        if (saved.getStatus() == ItemStatus.AVAILABLE) {
            messagingTemplate.convertAndSend("/topic/marketplace.itemUpdated", saved);
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PutMapping("/items/{id}")
    @Transactional
    public ResponseEntity<InventoryItem> updateFullItem(@PathVariable String id, @RequestBody Map<String, Object> payload) {
        InventoryItem item = itemRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Item not found"));
        applyStudioPayload(item, payload, false);
        InventoryItem saved = itemRepository.save(item);
        messagingTemplate.convertAndSend("/topic/marketplace.itemUpdated", saved);
        return ResponseEntity.ok(saved);
    }

    @PostMapping("/items/{id}/clone")
    @Transactional
    public ResponseEntity<InventoryItem> cloneItem(@PathVariable String id) {
        InventoryItem source = itemRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Item not found"));

        String suffix = UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        InventoryItem clone = InventoryItem.builder()
                .id("itm_stg_" + UUID.randomUUID().toString().substring(0, 8))
                .sku(source.getSku() + "-CLONE-" + suffix.substring(0, 4))
                .title(source.getTitle() + " (Copy)")
                .category(source.getCategory())
                .brand(source.getBrand())
                .conditionGrade(source.getConditionGrade())
                .conditionLabel(source.getConditionLabel())
                .askingPrice(source.getAskingPrice())
                .minPrice(source.getMinPrice())
                .originalMsrp(source.getOriginalMsrp())
                .status(ItemStatus.STAGED)
                .thumbnail(source.getThumbnail())
                .images(source.getImages())
                .macroPhotos(source.getMacroPhotos())
                .description(source.getDescription())
                .wearNotes(source.getWearNotes())
                .specs(source.getSpecs())
                .inspectionReport(source.getInspectionReport())
                .benchmarkImages(source.getBenchmarkImages())
                .accessoriesIncluded(source.getAccessoriesIncluded())
                .billType(source.getBillType())
                .warrantyInfo(source.getWarrantyInfo())
                .packagingType(source.getPackagingType())
                .packageChecklist(source.getPackageChecklist())
                .serialNumber("HOT-SN-" + suffix)
                .stressTestBadge(source.getStressTestBadge())
                .batchGroup(source.getBatchGroup())
                .build();

        return ResponseEntity.status(HttpStatus.CREATED).body(itemRepository.save(clone));
    }

    private void applyStudioPayload(InventoryItem item, Map<String, Object> p, boolean isCreate) {
        if (isCreate) {
            String catStr = getStr(p, "category", "GPU").toUpperCase();
            item.setId("itm_" + catStr.toLowerCase() + "_" + UUID.randomUUID().toString().substring(0, 8));
        }
        if (hasKey(p, "title")) item.setTitle(getStr(p, "title", "Untitled Hardware"));
        else if (isCreate) item.setTitle("Untitled Hardware");

        if (hasKey(p, "sku")) item.setSku(getStr(p, "sku", "HOT-" + (1000 + new Random().nextInt(9000))));
        else if (isCreate) item.setSku("HOT-" + (1000 + new Random().nextInt(9000)));

        if (hasKey(p, "brand")) item.setBrand(getStr(p, "brand", "HighOnTek Verified"));
        else if (isCreate) item.setBrand("HighOnTek Verified");

        if (hasKey(p, "category")) {
            String rawCat = getStr(p, "category", "GPU").trim().toUpperCase().replaceAll("[^A-Z0-9]+", "_");
            item.setCategory(rawCat.isBlank() ? "GPU" : rawCat);
        } else if (isCreate) {
            item.setCategory("GPU");
        }

        if (hasKey(p, "condition_grade", "conditionGrade")) {
            try { item.setConditionGrade(ConditionGrade.valueOf(getStr(p, "condition_grade", "conditionGrade", "PRISTINE").toUpperCase())); }
            catch (Exception ignored) { if (isCreate) item.setConditionGrade(ConditionGrade.PRISTINE); }
        } else if (isCreate) {
            item.setConditionGrade(ConditionGrade.PRISTINE);
        }

        if (hasKey(p, "condition_label", "conditionLabel")) item.setConditionLabel(getStr(p, "condition_label", "conditionLabel", "Pristine [A+]"));
        else if (isCreate) item.setConditionLabel("Pristine [A+]");

        Integer ask = getInt(p, "asking_price", "askingPrice");
        if (ask != null) item.setAskingPrice(ask);
        else if (isCreate) item.setAskingPrice(0);

        Integer min = getInt(p, "min_price", "minPrice");
        if (min != null) item.setMinPrice(min);

        Integer msrp = getInt(p, "original_msrp", "originalMsrp");
        if (msrp != null) item.setOriginalMsrp(msrp);
        else if (isCreate) item.setOriginalMsrp(item.getAskingPrice() != null ? item.getAskingPrice() : 0);

        if (hasKey(p, "status")) {
            try { item.setStatus(ItemStatus.valueOf(getStr(p, "status", "STAGED").toUpperCase())); }
            catch (Exception ignored) { if (isCreate) item.setStatus(ItemStatus.STAGED); }
        } else if (isCreate) {
            item.setStatus(ItemStatus.STAGED);
        }

        if (hasKey(p, "thumbnail")) item.setThumbnail(getStr(p, "thumbnail", ""));
        else if (isCreate) item.setThumbnail("");

        if (hasKey(p, "images")) item.setImages(toJsonString(getObj(p, "images"), "[]"));
        else if (isCreate) item.setImages("[]");

        if (hasKey(p, "macro_photos", "macroPhotos")) item.setMacroPhotos(toJsonString(getObj(p, "macro_photos", "macroPhotos"), "[]"));
        else if (isCreate) item.setMacroPhotos("[]");

        if (hasKey(p, "description")) item.setDescription(getStr(p, "description", ""));
        else if (isCreate) item.setDescription("");

        if (hasKey(p, "wear_notes", "wearNotes")) item.setWearNotes(getStr(p, "wear_notes", "wearNotes", ""));
        else if (isCreate) item.setWearNotes("");

        if (hasKey(p, "specs")) item.setSpecs(toJsonString(getObj(p, "specs"), "{}"));
        else if (isCreate) item.setSpecs("{}");

        if (hasKey(p, "inspection_report", "inspectionReport")) item.setInspectionReport(toJsonString(getObj(p, "inspection_report", "inspectionReport"), "{}"));
        else if (isCreate) item.setInspectionReport("{}");

        if (hasKey(p, "benchmark_images", "benchmarkImages")) item.setBenchmarkImages(toJsonString(getObj(p, "benchmark_images", "benchmarkImages"), "[]"));
        else if (isCreate) item.setBenchmarkImages("[]");

        if (hasKey(p, "accessories_included", "accessoriesIncluded")) item.setAccessoriesIncluded(toJsonString(getObj(p, "accessories_included", "accessoriesIncluded"), "[]"));
        if (hasKey(p, "bill_type", "billType")) item.setBillType(getStr(p, "bill_type", "billType", "NONE"));
        if (hasKey(p, "warranty_info", "warrantyInfo")) item.setWarrantyInfo(getStr(p, "warranty_info", "warrantyInfo", ""));
        if (hasKey(p, "packaging_type", "packagingType")) item.setPackagingType(getStr(p, "packaging_type", "packagingType", "CUSTOM_ANTISTATIC_PACK"));
        if (hasKey(p, "package_checklist", "packageChecklist")) item.setPackageChecklist(toJsonString(getObj(p, "package_checklist", "packageChecklist"), "[]"));

        if (hasKey(p, "serial_number", "serialNumber")) item.setSerialNumber(getStr(p, "serial_number", "serialNumber", "HOT-SN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase()));
        else if (isCreate) item.setSerialNumber("HOT-SN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());

        if (hasKey(p, "stress_test_badge", "stressTestBadge")) item.setStressTestBadge(getStr(p, "stress_test_badge", "stressTestBadge", ""));
        if (hasKey(p, "batch_group", "batchGroup")) item.setBatchGroup(getStr(p, "batch_group", "batchGroup", ""));
    }

    private boolean hasKey(Map<String, Object> m, String... keys) {
        for (String k : keys) if (m.containsKey(k)) return true;
        return false;
    }

    private Object getObj(Map<String, Object> m, String... keys) {
        for (String k : keys) if (m.containsKey(k)) return m.get(k);
        return null;
    }

    private String getStr(Map<String, Object> m, String k1, String def) {
        Object v = m.get(k1);
        return v != null ? String.valueOf(v) : def;
    }

    private String getStr(Map<String, Object> m, String k1, String k2, String def) {
        Object v = m.containsKey(k1) ? m.get(k1) : m.get(k2);
        return v != null ? String.valueOf(v) : def;
    }

    private Integer getInt(Map<String, Object> m, String k1, String k2) {
        Object v = m.containsKey(k1) ? m.get(k1) : m.get(k2);
        if (v == null || String.valueOf(v).isBlank()) return null;
        if (v instanceof Number n) return n.intValue();
        try { return Integer.parseInt(String.valueOf(v).replaceAll("[^0-9-]", "")); }
        catch (Exception e) { return null; }
    }

    private String toJsonString(Object val, String fallback) {
        if (val == null) return fallback;
        if (val instanceof String s) return s.isBlank() ? fallback : s;
        try { return objectMapper.writeValueAsString(val); }
        catch (Exception e) { return fallback; }
    }

    // ==========================================
    // 7. Admin Accounts & Approvals & RBAC
    // ==========================================

    @GetMapping("/pending-approvals")
    public ResponseEntity<Map<String, Object>> getPendingApprovals() {
        List<UserDTO> adminCandidates = userRepository.findByRoleAndUserStatus(UserRole.ADMIN, UserStatus.PENDING_APPROVAL)
                .stream().map(UserDTO::fromEntity).collect(Collectors.toList());

        List<UserDTO> deletionRequests = userRepository.findByUserStatus(UserStatus.DELETION_REQUESTED)
                .stream().map(UserDTO::fromEntity).collect(Collectors.toList());

        return ResponseEntity.ok(Map.of(
                "adminCandidates", adminCandidates,
                "deletionRequests", deletionRequests
        ));
    }

    @GetMapping("/admins")
    public ResponseEntity<List<UserDTO>> getAllAdmins() {
        List<UserDTO> admins = userRepository.findByRole(UserRole.ADMIN)
                .stream().map(UserDTO::fromEntity).collect(Collectors.toList());
        return ResponseEntity.ok(admins);
    }

    @PostMapping("/approve-admin/{id}")
    @Transactional
    public ResponseEntity<UserDTO> approveAdmin(@PathVariable String id, @RequestBody(required = false) Map<String, String> body) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        user.setUserStatus(UserStatus.ACTIVE);
        user.setIsVerified(true);
        if (body != null && body.containsKey("permissions")) {
            user.setPermissions(body.get("permissions"));
        } else if (user.getPermissions() == null || user.getPermissions().isBlank()) {
            user.setPermissions("INVENTORY_READ,INVENTORY_WRITE,NEGOTIATION_MANAGE,ORDERS_VIEW");
        }

        User saved = userRepository.save(user);
        return ResponseEntity.ok(UserDTO.fromEntity(saved));
    }

    @PostMapping("/reject-admin/{id}")
    @Transactional
    public ResponseEntity<Map<String, String>> rejectAdmin(@PathVariable String id) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        user.setUserStatus(UserStatus.SUSPENDED);
        userRepository.save(user);

        return ResponseEntity.ok(Map.of("message", "Admin application rejected. Account suspended."));
    }

    @PutMapping("/users/{id}/permissions")
    @Transactional
    public ResponseEntity<UserDTO> updatePermissions(@PathVariable String id, @RequestBody Map<String, String> body) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        String permissions = body.get("permissions");
        user.setPermissions(permissions != null ? permissions : "");
        User saved = userRepository.save(user);

        return ResponseEntity.ok(UserDTO.fromEntity(saved));
    }

    @PostMapping("/approve-deletion/{id}")
    @Transactional
    public ResponseEntity<Map<String, Object>> approveAccountDeletion(@PathVariable String id) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        // Soft deletion & PII Anonymization:
        // Retains user ID, order histories, chat sessions, and financial ledgers intact for fraud & tax audits
        String shortId = user.getId().length() > 6 ? user.getId().substring(user.getId().length() - 6) : user.getId();
        user.setName("Deleted User #" + shortId);
        user.setPhone(null);
        user.setEmail("deleted_" + UUID.randomUUID().toString().substring(0, 8) + "@anonymized.highontek.com");
        user.setPassword("");
        user.setAvatar(null);
        user.setUserStatus(UserStatus.DELETED);
        user.setIsVerified(false);
        user.setEmailVerified(false);
        user.setPhoneVerified(false);
        user.setUpiId(null);
        user.setTagline(null);
        user.setCity(null);

        userRepository.save(user);

        return ResponseEntity.ok(Map.of(
                "message", "User account soft-deleted and PII anonymized. Immutable financial ledgers, orders, and chats preserved.",
                "userId", id
        ));
    }

    @PostMapping("/reject-deletion/{id}")
    @Transactional
    public ResponseEntity<Map<String, Object>> rejectAccountDeletion(@PathVariable String id) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        user.setUserStatus(UserStatus.ACTIVE);
        user.setDeletionReason(null);
        user.setDeletionRequestedAt(null);
        userRepository.save(user);

        return ResponseEntity.ok(Map.of(
                "message", "Account deletion request declined. User account restored to active status.",
                "userId", id
        ));
    }
}
